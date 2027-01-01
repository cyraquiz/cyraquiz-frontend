import React from "react";

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, info) {
    if (import.meta.env.DEV) {
      console.error("[ErrorBoundary]", error, info);
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="eb-page" id="main-content" role="alert">
          <div className="eb-card">
            <img src="/logo.svg" alt="CYRAQuiz" className="eb-logo" width="115" height="64" />
            <h1 className="eb-title">Algo salió mal</h1>
            <p className="eb-text">Ocurrió un error inesperado en esta pantalla.</p>
            <div className="eb-actions">
              <button
                type="button"
                className="eb-btn-primary"
                onClick={() => window.location.reload()}
              >
                Recargar página
              </button>
              <button
                type="button"
                className="eb-btn-secondary"
                onClick={() => window.location.assign("/")}
              >
                Volver al inicio
              </button>
            </div>
          </div>
        </main>
      );
    }

    return this.props.children;
  }
}
