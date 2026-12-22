import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Comunicaciones | Gestión",
  description: "Espacio interno para organizar las comunicaciones y actividades.",
};

export const viewport: Viewport = {
  themeColor: "#f5f6f7",
  colorScheme: "light",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es-AR">
      <body>{children}</body>
    </html>
  );
}
