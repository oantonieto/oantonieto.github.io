// Cloudflare Pages Function de /lugar/<endereço>: devolve o app (index.html) com a prévia (OpenGraph) do Lugar, para o WhatsApp,
// o Instagram e os buscadores mostrarem o nome, o bairro, a categoria, a descrição e a foto. Quem abre no navegador recebe o mesmo app.
// Os dois valores abaixo são trocados na publicação (scripts/juntar-web-no-site.mjs) pelo endereço e pela chave PÚBLICA do Supabase;
// a chave só lê o que a RLS libera (Lugar no ar). Sem preço e sem nota: o Simbó mapeia, não julga.
const SUPABASE_URL = 'https://dvmsggkofviyutwtmrqa.supabase.co'
const SUPABASE_ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImR2bXNnZ2tvZnZpeXV0d3RtcnFhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTM4MDUyNTMsImV4cCI6MjEwOTM4MTI1M30.90Pcl5qzCythEzW-VOBPM74RbwR63xRZts_qZYBiYek'
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/
const cabecalhos = { apikey: SUPABASE_ANON, Authorization: `Bearer ${SUPABASE_ANON}` }
const cortar = (t, n) => (t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t)
const umSo = (v) => (Array.isArray(v) ? v[0] : v)

export async function onRequest({ request, params, env }) {
  const pagina = await env.ASSETS.fetch(new URL('/index.html', request.url))
  const slug = String(params.slug || '').toLowerCase()
  if (!SLUG.test(slug) || slug.length > 120) return pagina

  let lugar = null
  try {
    const r = await fetch(
      `${SUPABASE_URL}/rest/v1/places?slug=eq.${encodeURIComponent(slug)}&status=eq.active&select=name,short_description,place_photos(path),categories(name),neighborhoods(name)&limit=1`,
      { headers: cabecalhos },
    )
    if (r.ok) lugar = (await r.json())[0] ?? null
  } catch {
    // Sem banco agora: segue com a prévia geral, o app abre igual.
  }
  if (!lugar) return pagina

  const bairro = umSo(lugar.neighborhoods)?.name
  const categoria = umSo(lugar.categories)?.name
  const titulo = `${cortar(String(lugar.name), 60)}${bairro ? ` em ${bairro}` : ''} · Simbó`
  const partes = [lugar.short_description ? String(lugar.short_description) : categoria ? `${categoria}${bairro ? ` em ${bairro}` : ''}.` : '', 'Veja no mapa, com o metrô por perto.']
  const descricao = cortar(partes.filter(Boolean).join(' '), 200)
  const endereco = new URL(`/lugar/${slug}`, request.url).toString()
  const foto = umSo(lugar.place_photos)?.path
  const imagem = foto ? `${SUPABASE_URL}/storage/v1/object/public/place-photos/${foto}` : new URL('/compartilhar.png', request.url).toString()

  const definir = (valor) => ({ element: (el) => el.setAttribute('content', valor) })
  const reescritor = new HTMLRewriter()
    .on('title', { element: (el) => el.setInnerContent(titulo) })
    .on('meta[name="description"]', definir(descricao))
    .on('meta[property="og:title"]', definir(titulo))
    .on('meta[property="og:description"]', definir(descricao))
    .on('meta[property="og:url"]', definir(endereco))
    .on('meta[property="og:image"]', definir(imagem))
    .on('meta[property="og:type"]', definir('place'))
    .on('meta[name="twitter:image"]', definir(imagem))

  const resposta = new Response(pagina.body, pagina)
  resposta.headers.set('Cache-Control', 'public, max-age=300')
  return reescritor.transform(resposta)
}
