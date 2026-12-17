const params = new URLSearchParams(location.search)
if (params.has('rush')) void import('./rush').then(show)
else if (params.has('strategy') || params.has('salon') || params.has('intro'))
  void import('./main').then(show)
else void import('./launch').then(show)
export {}
function show() {
  document.querySelector('main')!.hidden = false
}
