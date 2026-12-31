import "./style.css";
export const metadata = { title: "Muse • Image studio" };
export default function Layout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
