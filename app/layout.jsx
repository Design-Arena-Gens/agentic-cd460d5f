import './globals.css';

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>Image Compress App</title>
        <meta name="description" content="Compress images in your browser quickly and privately." />
      </head>
      <body>
        <div className="container">
          <header className="header">
            <div className="brand">Image Compress App</div>
            <a className="link" href="https://vercel.com" target="_blank" rel="noreferrer">Deployed on Vercel</a>
          </header>
          {children}
          <footer className="footer">All processing happens in your browser.</footer>
        </div>
      </body>
    </html>
  );
}
