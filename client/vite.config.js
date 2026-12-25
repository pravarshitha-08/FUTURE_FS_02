export default { server: { proxy: { '/api': 'http://localhost:5000' } }, esbuild: { jsx: 'automatic' } };
