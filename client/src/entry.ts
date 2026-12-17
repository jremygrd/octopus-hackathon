if (new URLSearchParams(location.search).has('rush')) void import('./rush')
else void import('./main')
export {}
