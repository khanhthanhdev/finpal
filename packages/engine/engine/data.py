"""Read-only access to the data package.

Every customer query takes the case's sme_id as a parameter, so evaluating one case never
reads another customer's rows. The product catalogue is shared and loaded whole.
"""

from __future__ import annotations

import sqlite3
from dataclasses import dataclass
from datetime import date
from pathlib import Path

DEFAULT_DB = Path(__file__).resolve().parents[3] / "data" / "working_capital.sqlite"


def num(row: dict, column: str) -> int:
    """An integer column stored as text; blank reads as 0."""
    value = row[column]
    return int(float(value)) if value not in (None, "") else 0


@dataclass(frozen=True)
class Week:
    week: int
    start: date
    end: date
    inflow: int
    outflow: int


@dataclass(frozen=True)
class SourceDocument:
    """The receivable, order or harvest that repays a facility of one source kind."""

    kind: str
    table: str
    doc_id: str
    amount: int
    due: date


@dataclass(frozen=True)
class CaseData:
    case: dict
    weeks: tuple[Week, ...]
    sources: dict[str, SourceDocument]
    documents: tuple[dict, ...]
    payables: tuple[dict, ...] = ()  # open supplier bills
    receivables: tuple[dict, ...] = ()  # open customer invoices, with the customer's la_anchor
    recurring: tuple[dict, ...] = ()

    @property
    def case_id(self) -> str:
        return self.case["sme_id"]

    @property
    def evaluation_date(self) -> date:
        return date.fromisoformat(self.case["ngay_danh_gia"])


# Source kind: (case column holding its value, filter that picks its open invoices).
_RECEIVABLE_SOURCES = {
    "khoan_phai_thu": ("cong_no_xac_nhan_vnd", "xac_nhan_cong_no = '1'"),
    "chung_tu_xuat": ("chung_tu_xuat_vnd", "bo_chung_tu_xuat = '1'"),
    "san_tmdt": ("doanh_thu_san_cho_ve_vnd", "phan_loai_khach = 'san_tmdt'"),
}


class DataStore:
    def __init__(self, path: Path | str = DEFAULT_DB):
        uri = Path(path).resolve().as_uri() + "?mode=ro"
        self._con = sqlite3.connect(uri, uri=True)
        self._con.row_factory = sqlite3.Row

    def close(self) -> None:
        self._con.close()

    def case_ids(self) -> list[str]:
        return [r[0] for r in self._con.execute("SELECT sme_id FROM working_capital_cases ORDER BY sme_id")]

    def case_summaries(self) -> tuple[dict, ...]:
        return self._rows(
            "SELECT sme_id, ten_doanh_nghiep, loai_hinh, nganh, pham_vi_tu_van, ngay_chi_trong_yeu "
            "FROM working_capital_cases ORDER BY sme_id"
        )

    def sme_id_for_tax_code(self, tax_code: str) -> str | None:
        """The case a customer signs up to: the one row with this tax code, or None."""
        row = self._con.execute(
            "SELECT sme_id FROM working_capital_cases WHERE ma_so_thue_gia_lap = ?", (tax_code.strip(),)
        ).fetchone()
        return row[0] if row else None

    def bank_names(self, sme_id: str) -> list[str]:
        """The banks holding the customer's accounts, as the data package lists them."""
        sql = "SELECT DISTINCT ngan_hang FROM bank_accounts WHERE sme_id = ? ORDER BY ngan_hang"
        return [r[0] for r in self._con.execute(sql, (sme_id,))]

    def products(self) -> list[dict]:
        return [dict(r) for r in self._con.execute("SELECT * FROM financing_products ORDER BY rowid")]

    def load_case(self, sme_id: str) -> CaseData:
        row = self._con.execute("SELECT * FROM working_capital_cases WHERE sme_id = ?", (sme_id,)).fetchone()
        if row is None:
            raise KeyError(f"unknown case {sme_id}")
        case = dict(row)
        weeks = tuple(
            Week(
                week=int(r["tuan"]),
                start=date.fromisoformat(r["ngay_bat_dau"]),
                end=date.fromisoformat(r["ngay_ket_thuc"]),
                inflow=num(r, "thu_ky_vong_vnd"),
                outflow=num(r, "chi_ky_vong_vnd"),
            )
            for r in self._con.execute(
                "SELECT * FROM weekly_cashflow_forecast WHERE sme_id = ? ORDER BY CAST(tuan AS INTEGER)",
                (sme_id,),
            )
        )
        documents = tuple(
            dict(r)
            for r in self._con.execute(
                "SELECT ma_ho_so, ten_ho_so, trang_thai FROM credit_file_items WHERE sme_id = ? ORDER BY rowid",
                (sme_id,),
            )
        )
        payables = self._rows(
            "SELECT bill_id, supplier_id, han_thanh_toan, CAST(con_lai_vnd AS INTEGER) AS con_lai_vnd "
            "FROM accounts_payable WHERE sme_id = ? AND trang_thai <> 'da_tra' ORDER BY bill_id",
            sme_id,
        )
        receivables = self._rows(
            "SELECT a.invoice_id, a.customer_id, a.ngay_thu_du_kien, CAST(a.con_lai_vnd AS INTEGER) AS con_lai_vnd, "
            "a.xac_nhan_cong_no, c.la_anchor FROM accounts_receivable a "
            "JOIN customers c ON c.customer_id = a.customer_id AND c.sme_id = a.sme_id "
            "WHERE a.sme_id = ? AND a.trang_thai <> 'da_thu' ORDER BY a.invoice_id",
            sme_id,
        )
        recurring = self._rows(
            "SELECT loai, ten, CAST(so_tien_moi_ky_vnd AS INTEGER) AS so_tien_moi_ky_vnd, chu_ky "
            "FROM recurring_expenses WHERE sme_id = ? ORDER BY CAST(so_tien_moi_ky_vnd AS INTEGER) DESC",
            sme_id,
        )
        return CaseData(case, weeks, self._sources(case), documents, payables, receivables, recurring)

    def _rows(self, sql: str, *args) -> tuple[dict, ...]:
        return tuple(dict(r) for r in self._con.execute(sql, args))

    def _sources(self, case: dict) -> dict[str, SourceDocument]:
        """Each source value in the case row matches exactly one open document in the data package."""
        sme_id = case["sme_id"]
        sources = {}
        for kind, (column, condition) in _RECEIVABLE_SOURCES.items():
            value = num(case, column)
            if value <= 0:
                continue
            r = self._con.execute(
                "SELECT invoice_id, ngay_thu_du_kien FROM accounts_receivable "
                f"WHERE sme_id = ? AND trang_thai <> 'da_thu' AND {condition} "
                "AND CAST(con_lai_vnd AS INTEGER) = ? ORDER BY invoice_id LIMIT 1",
                (sme_id, value),
            ).fetchone()
            if r:
                sources[kind] = SourceDocument(kind, "accounts_receivable", r[0], value, date.fromisoformat(r[1]))
        order_cost = num(case, "chi_phi_don_hang_vnd")
        if order_cost > 0:
            r = self._con.execute(
                "SELECT order_id, ngay_thu_tien_du_kien FROM sales_orders "
                "WHERE sme_id = ? AND CAST(chi_phi_thuc_hien_vnd AS INTEGER) = ? ORDER BY order_id LIMIT 1",
                (sme_id, order_cost),
            ).fetchone()
            if r:
                sources["don_hang"] = SourceDocument(
                    "don_hang", "sales_orders", r[0], order_cost, date.fromisoformat(r[1])
                )
        if case["ngay_thu_vu_du_kien"]:
            sources["nong_san"] = SourceDocument(
                "nong_san",
                "working_capital_cases",
                "ngay_thu_vu_du_kien",
                num(case, "gia_tri_tsbd_vnd"),
                date.fromisoformat(case["ngay_thu_vu_du_kien"]),
            )
        return sources
