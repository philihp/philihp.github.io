import Link from 'next/link'

export const metadata = {
  title: '404'
}

export default function NotFound() {
  return (
    <div>
      <h1>404 Not Found</h1>
      <p>The requested page could not be found.</p>
      <p>
        <Link href="/">← Back home</Link>
      </p>
    </div>
  )
}
