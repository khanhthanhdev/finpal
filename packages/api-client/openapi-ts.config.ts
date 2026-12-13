import { defineConfig } from '@hey-api/openapi-ts';

// Generated from the FastAPI document, so a Pydantic change breaks the web build, not the demo.
export default defineConfig({
  input: '../../apps/api/openapi.json',
  output: 'src/client',
  plugins: [
    '@hey-api/client-fetch',
    '@hey-api/typescript',
    'valibot',
    // Every response is checked against its valibot schema at run time.
    { name: '@hey-api/sdk', validator: 'valibot' },
    '@tanstack/react-query',
  ],
});
