import './globals.css';

export const metadata = {
  title: 'Options Edge',
  description: 'AI options scanner and contract rater'
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
