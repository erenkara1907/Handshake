import { useEffect } from 'react'

const PRODUCT = 'Handshake'

export function usePageTitle(title: string): void {
  useEffect(() => {
    document.title = `${title} | ${PRODUCT}`
  }, [title])
}
