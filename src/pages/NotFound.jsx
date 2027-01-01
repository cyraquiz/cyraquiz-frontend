import { useNavigate } from "react-router-dom";

export default function NotFound() {
  const navigate = useNavigate();

  return (
    <main className="eb-page" id="main-content">
      <div className="eb-card">
        <img src="/logo.svg" alt="CYRAQuiz" className="eb-logo" width="115" height="64" />
        <p className="eb-code" aria-hidden="true">404</p>
        <h1 className="eb-title">Página no encontrada</h1>
        <p className="eb-text">El enlace no existe o la partida ya terminó.</p>
        <div className="eb-actions">
          <button
            type="button"
            className="eb-btn-primary"
            onClick={() => navigate("/join")}
          >
            Unirme a una partida
          </button>
          <button
            type="button"
            className="eb-btn-secondary"
            onClick={() => navigate("/")}
          >
            Ir al inicio
          </button>
        </div>
      </div>
    </main>
  );
}
