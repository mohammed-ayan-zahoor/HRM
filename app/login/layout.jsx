import { Mulish } from "next/font/google";

const mulish = Mulish({
  subsets: ["latin"],
  weight: ["400", "600"],
  display: "swap",
});

export default function LoginLayout({ children }) {
  return <div className={mulish.className}>{children}</div>;
}
