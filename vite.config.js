import { defineConfig } from 'vite'
import basicSsl from '@vitejs/plugin-basic-ssl'
import {existsSync} from 'node:fs'

const https = process.env.HTTPS === '1'
export default defineConfig({
  plugins: [
    ...(https ? [basicSsl()] : []),
    {
      name: 'archive-directory-indexes',
      configureServer(server){
        // Vite's development fallback otherwise serves the homepage at public archive URLs.
        server.middlewares.use((req,_res,next)=>{
          const url=new URL(req.url,'http://localhost')
          if(/^\/(work|blog)(\/[a-z0-9-]+)*\/$/.test(url.pathname)){
            const index=url.pathname+'index.html'
            if(existsSync(new URL('./public'+index,import.meta.url)))req.url=index+url.search
          }
          next()
        })
      }
    }
  ],
  build: {
    target: 'esnext',
    rollupOptions: {input: ['index.html','blog/2009/12/08/generous/index.html','orbit/index.html','orbit/generous/index.html','lab/goo/index.html']}
  },
  optimizeDeps: { esbuildOptions: { target: 'esnext' } },
  server: { host: https }
})
