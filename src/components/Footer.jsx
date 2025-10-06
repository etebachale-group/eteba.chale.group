function Footer() {
  return (
    <footer className="footer py-4 mt-5 border-top">
      <div className="container d-flex justify-content-between align-items-center">
        <span>© {new Date().getFullYear()} Eteba Chale Group</span>
        <div className="small text-muted">Hecho con React + Bootstrap</div>
      </div>
    </footer>
  );
}

window.Footer = Footer;
