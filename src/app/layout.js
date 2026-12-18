import "./globals.css";

export const metadata = {
  title: "The Hidden Café & Restro | QR Ordering & Management",
  description:
    "A little away from the noise. A little closer to peace. Complete Cafe Management, QR Ordering & Kitchen Display System.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col bg-stone-50 text-stone-900 font-sans">
        {children}
      </body>
    </html>
  );
}
