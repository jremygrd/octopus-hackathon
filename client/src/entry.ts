const params = new URLSearchParams(location.search)
if (params.has('rush')) void import('./rush')
else if (params.has('strategy') || params.has('salon')) void import('./main')
else void import('./launch')
export {}
