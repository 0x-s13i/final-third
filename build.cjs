const esbuild=require('esbuild'),fs=require('fs')
const file=p=>fs.readFileSync(p,'utf8')
const font=(f,w)=>fs.readFileSync('node_modules/@fontsource/'+f+'/files/'+f+'-latin-'+w+'.woff2').toString('base64')
const source=esbuild.buildSync({entryPoints:['src/main.js'],bundle:true,minify:true,legalComments:'none',format:'iife',write:false,target:'es2020'}).outputFiles[0].text
const host=process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL
const site=process.env.SITE_URL || (host ? 'https://'+host+'/' : '')
const image=site ? new URL('social-preview.jpg',site).href : 'social-preview.jpg'
const html=file('src/page.html').replace('MOBILE_CSS',()=>file('src/mobile.css')).replace('SHARE_IMAGE',image).replace('DISPLAY',font('barlow-condensed','800-italic')).replace('UIFONT',font('barlow','700-normal')).replace('BODYFONT',font('barlow','500-normal')).replace('CODEHERE',()=>source.replace(/<\/script/gi,'<\\/script'))
fs.mkdirSync('dist',{recursive:true})
fs.copyFileSync('social-preview.jpg','dist/social-preview.jpg')
fs.writeFileSync('dist/index.html',html+'\n<!--\n'+['three','@fontsource/barlow','@fontsource/barlow-condensed'].map(p=>file('node_modules/'+p+'/LICENSE')).join('\n')+'\n-->')
