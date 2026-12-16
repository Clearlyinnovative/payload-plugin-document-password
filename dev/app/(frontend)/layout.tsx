/**
 * Frontend layout for the plugin sandbox.
 */
import React from 'react'
import './styles.css'

type Args = {
  children: React.ReactNode
}

/**
 * Minimal HTML shell for public demo pages.
 *
 * @param props - Layout children.
 * @returns Document shell.
 */
export default function FrontendLayout({ children }: Args): React.ReactElement {
  return (
    <html lang="en">
      <body>
        <header className="site-header">
          <a href="/">Document password plugin — dev</a>
          <nav>
            <a href="/admin">Admin</a>
          </nav>
        </header>
        <main className="site-main">{children}</main>
      </body>
    </html>
  )
}
