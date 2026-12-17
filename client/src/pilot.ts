// Le premier onglet retrouve le pilote permanent. Les autres peuvent rejoindre
// le même salon avec leurs propres identités, conservées au rechargement.
export async function pilotSession(key: string) {
  const session = sessionStorage.getItem(key)
  const saved = localStorage.getItem(key)
  const primary =
    navigator.locks && (!saved || !session || session === saved)
      ? await new Promise<boolean>((resolve) => {
          navigator.locks
            .request(key, { ifAvailable: true }, (lock) => {
              resolve(!!lock)
              if (lock)
                return new Promise<void>((release) =>
                  window.addEventListener('pagehide', () => release(), {
                    once: true,
                  }),
                )
            })
            .catch(() => resolve(false))
        })
      : false
  return {
    token: session ?? (primary ? saved : null) ?? undefined,
    remember(token: string) {
      sessionStorage.setItem(key, token)
      if (primary) localStorage.setItem(key, token)
    },
  }
}
