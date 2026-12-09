import "./globals.css";
import Providers from "@/components/providers/Providers";

export const metadata = {
  title: "Vianney HRM — Human Resource Management",
  description: "Vianney Standalone Attendance, Payroll & HRM System",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className="antialiased selection:bg-[#EDE3F8] selection:text-[#7A2FB0]">
        <Providers>
          {children}
        </Providers>
      </body>
    </html>
  );
}
