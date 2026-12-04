export default function LoginLayout({ children }) {
  return (
    <>
      <link rel="preconnect" href="https://fonts.googleapis.com" />
      <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
      <link
        href="https://fonts.googleapis.com/css2?family=Mulish:wght@400;600&display=swap"
        rel="stylesheet"
      />
      <div style={{ fontFamily: "'Mulish', system-ui, sans-serif", fontOpticalSizing: "auto" }}>
        {children}
      </div>
    </>
  );
}
