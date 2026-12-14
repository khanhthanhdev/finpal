"""What crawlers and agents read to find their way: robots.txt, sitemap.xml, the API catalog (RFC 9727)
and the Link headers on the homepage (RFC 8288) and Markdown versions of the public pages."""

import json
from collections.abc import Awaitable, Callable
from xml.sax.saxutils import escape

from fastapi import APIRouter, Request, Response

from .settings import settings

router = APIRouter(include_in_schema=False)

# Pages anyone can open. Every other page needs a session and shows customer data, so it stays
# out of the sitemap. A new public page in the web app goes here and appears in the sitemap at once.
PUBLIC_PATHS = ("/login",)


def origin(request: Request) -> str:
    """The canonical origin: H4B_PUBLIC_URL, else the one the request arrived on (the proxy headers are trusted)."""
    return (settings().h4b_public_url or str(request.base_url)).rstrip("/")


@router.get("/robots.txt")
def robots_txt(request: Request) -> Response:
    body = f"User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /cases\n\nSitemap: {origin(request)}/sitemap.xml\n"
    return Response(body, media_type="text/plain")


@router.get("/sitemap.xml")
def sitemap_xml(request: Request) -> Response:
    base = origin(request)
    urls = "".join(f"<url><loc>{escape(base + path)}</loc></url>" for path in PUBLIC_PATHS)
    body = f'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">{urls}</urlset>\n'
    return Response(body, media_type="application/xml")


# FastAPI serves the OpenAPI document and the interactive docs at these paths.
OPENAPI_JSON = "/openapi.json"
DOCS = "/docs"

HOMEPAGE_LINKS = (
    '</.well-known/api-catalog>; rel="api-catalog"',
    f'<{OPENAPI_JSON}>; rel="service-desc"; type="application/json"',
    f'<{DOCS}>; rel="service-doc"; type="text/html"',
)


@router.get("/.well-known/api-catalog")
def api_catalog(request: Request) -> Response:
    base = origin(request)
    api = {
        "anchor": f"{base}/api",
        "service-desc": [{"href": base + OPENAPI_JSON, "type": "application/json"}],
        "service-doc": [{"href": base + DOCS, "type": "text/html"}],
    }
    return Response(
        json.dumps({"linkset": [api]}),
        media_type='application/linkset+json; profile="https://www.rfc-editor.org/info/rfc9727"',
    )


async def add_link_headers(request: Request, call_next: Callable[[Request], Awaitable[Response]]) -> Response:
    """Middleware: point agents that fetch the homepage at the API catalog and docs."""
    response = await call_next(request)
    if request.url.path == "/":
        for link in HOMEPAGE_LINKS:
            response.headers.append("Link", link)
    return response


def markdown_pages(base: str) -> dict[str, str]:
    """Markdown for the public pages. The web app is a client-rendered shell, so converting its HTML would give an empty page."""
    return {
        "/": f"""# Tư vấn vốn lưu động

Trợ lý tư vấn vốn lưu động cho doanh nghiệp nhỏ và vừa. Một bộ quy tắc tính mọi con số và kết luận;
mô hình chỉ soạn lời giải thích; chuyên viên quan hệ khách hàng (RM) duyệt trước khi khách hàng thấy bất cứ điều gì.

- [Đăng nhập]({base}/login): môi trường sandbox, chọn một người dùng demo. Hồ sơ của khách hàng cần phiên đăng nhập và không công khai.
- [Tài liệu API]({base}{DOCS}): giao diện tương tác của API.
- [Mô tả OpenAPI]({base}{OPENAPI_JSON})
- [API catalog]({base}/.well-known/api-catalog)
- [Sitemap]({base}/sitemap.xml)
""",
        "/login": f"""# Đăng nhập | Tư vấn vốn lưu động

Đăng nhập giả lập: chọn một người dùng demo (khách hàng, RM hoặc vai trò khác). Môi trường sandbox không có danh tính thật.

Danh sách người dùng demo và đăng nhập qua API: xem [tài liệu API]({base}{DOCS}).

[Về trang chủ]({base}/)
""",
    }


def prefers_markdown(accept: str) -> bool:
    """True when Accept ranks text/markdown at least as high as text/html. A browser's Accept never lists markdown."""
    q = {"text/markdown": 0.0, "text/html": 0.0}
    for item in accept.split(","):
        media, _, params = item.partition(";")
        media = media.strip().lower()
        if media in q:
            weight = params.strip().lower().removeprefix("q=") if params.strip().lower().startswith("q=") else "1"
            try:
                q[media] = float(weight)
            except ValueError:
                q[media] = 0.0
    return q["text/markdown"] > 0 and q["text/markdown"] >= q["text/html"]


async def negotiate_markdown(request: Request, call_next: Callable[[Request], Awaitable[Response]]) -> Response:
    """Middleware: answer a public page with Markdown when the client asks for it; HTML stays the default."""
    page = markdown_pages(origin(request)).get(request.url.path) if request.method in ("GET", "HEAD") else None
    if page is None:
        return await call_next(request)
    if prefers_markdown(request.headers.get("accept", "")):
        response: Response = Response(page, media_type="text/markdown; charset=utf-8")
        response.headers["x-markdown-tokens"] = str(-(-len(page) // 4))  # an estimate: about 4 characters per token
    else:
        response = await call_next(request)
    response.headers["Vary"] = "Accept"  # one URL, two representations: caches must tell them apart
    return response
