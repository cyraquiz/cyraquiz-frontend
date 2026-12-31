import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X, Mail, Lock, Eye, EyeOff, CheckCircle, AlertCircle, KeyRound } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { apiFetch } from "../../utils/api";
import { devError } from "../../utils/logger";
import { useFocusTrap } from "../../hooks/useFocusTrap";
import "./AuthModal.css";

export default function AuthModal() {
  const { isAuthModalOpen, authMode, closeAuthModal, switchToLogin, switchToRegister, switchToForgot, login } = useAuth();
  const navigate   = useNavigate();
  const modalRef   = useFocusTrap(isAuthModalOpen);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [teacherCode, setTeacherCode] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isSlowServer, setIsSlowServer] = useState(false);

  useEffect(() => {
    if (!isLoading) {
      setIsSlowServer(false);
      return;
    }
    const timer = window.setTimeout(() => setIsSlowServer(true), 4000);
    return () => window.clearTimeout(timer);
  }, [isLoading]);

  const resetForm = () => {
    setEmail("");
    setPassword("");
    setConfirmPassword("");
    setTeacherCode("");
    setShowPassword(false);
    setShowConfirmPassword(false);
    setError("");
    setSuccessMsg("");
    setIsLoading(false);
  };


  const handleClose = () => {
    resetForm();
    closeAuthModal();
  };

  const handleSwitchMode = (mode) => {
    resetForm();
    if (mode === 'login') switchToLogin();
    else if (mode === 'register') switchToRegister();
    else switchToForgot();
  };

  const handleSwitchToForgot = () => {
    setError('');
    setSuccessMsg('');
    setPassword('');
    setConfirmPassword('');
    switchToForgot();
  };

  const handleForgotPassword = async (e) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);
    try {
      const response = await apiFetch('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
      const data = await response.json();
      if (response.ok) {
        setSuccessMsg(data.message);
      } else {
        setError(data.error || 'Error al procesar la solicitud');
      }
    } catch {
      setError('No se pudo conectar con el servidor.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setError("");
    setIsLoading(true);

    try {
      const response = await apiFetch("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });

      const data = await response.json();

      if (response.ok) {
        login(data.token, data.user.email);
        handleClose();
        navigate("/host");
      } else {
        setError(data.error || "Credenciales incorrectas");
      }
    } catch (err) {
      devError(err);
      setError("No se pudo conectar con el servidor.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    setError("");
    setSuccessMsg("");

    if (password !== confirmPassword) {
      setError("Las contraseñas no coinciden");
      return;
    }
    if (password.length < 6) {
      setError("La contraseña debe tener al menos 6 caracteres");
      return;
    }
    if (!teacherCode.trim()) {
      setError("El código de profesor es requerido");
      return;
    }

    setIsLoading(true);

    try {
      const response = await apiFetch("/auth/register", {
        method: "POST",
        body: JSON.stringify({ email, password, teacher_code: teacherCode.trim() }),
      });

      const data = await response.json();

      if (response.ok) {
        setSuccessMsg("¡Registro exitoso! Ya puedes iniciar sesión.");
        setTimeout(() => handleSwitchMode('login'), 2500);
      } else {
        setError(data.error || "Error al registrar usuario");
      }
    } catch (err) {
      devError(err);
      setError("No se pudo conectar con el servidor.");
    } finally {
      setIsLoading(false);
    }
  };


  return (
    <>
      <div
        className={`auth-modal-backdrop${isAuthModalOpen ? " auth-modal-backdrop--open" : ""}`}
        onClick={handleClose}
        aria-hidden="true"
      />
      <div
        ref={modalRef}
        className={`auth-modal-container${isAuthModalOpen ? " auth-modal-container--open" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-modal-title"
        aria-hidden={!isAuthModalOpen}
      >
        {isAuthModalOpen && <div className="auth-modal">
              <button className="auth-modal-close" onClick={handleClose} aria-label="Cerrar ventana">
                <X size={24} />
              </button>

              <div className="auth-modal-header">
                <div className="auth-logo">
                  <img src="/logo.svg" alt="CYRAQuiz" />
                </div>
                <h2 className="auth-modal-title" id="auth-modal-title">
                  {authMode === 'login' ? 'Bienvenido de nuevo'
                    : authMode === 'register' ? 'Crear cuenta'
                    : 'Recuperar contraseña'}
                </h2>
                <p className="auth-modal-subtitle">
                  {authMode === 'login' ? 'Ingresa tus credenciales para continuar'
                    : authMode === 'register' ? 'Únete y comienza a crear quizzes interactivos'
                    : 'Ingresa tu correo y te enviaremos un enlace'}
                </p>
              </div>

              <AnimatePresence mode="wait">
                {error && (
                  <motion.div
                    className="auth-message auth-message-error"
                    initial={{ opacity: 0, y: -10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                  >
                    <AlertCircle size={18} />
                    <span>{error}</span>
                  </motion.div>
                )}

                {successMsg && (
                  <motion.div
                    className="auth-message auth-message-success"
                    initial={{ opacity: 0, y: -10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                  >
                    <CheckCircle size={18} />
                    <span>{successMsg}</span>
                  </motion.div>
                )}
              </AnimatePresence>

              <form onSubmit={
                authMode === 'login' ? handleLogin
                  : authMode === 'register' ? handleRegister
                  : handleForgotPassword
              }>
                <div className="auth-form-group">
                  <label className="auth-label">
                    <Mail size={18} />
                    <span>Correo Electrónico</span>
                  </label>
                  <input
                    type="email"
                    className="auth-input"
                    placeholder="tu@email.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    disabled={isLoading || successMsg}
                  />
                </div>

                {authMode !== 'forgot' && (
                  <div className="auth-form-group">
                    <label className="auth-label">
                      <Lock size={18} />
                      <span>Contraseña</span>
                    </label>
                    <div className="auth-input-wrapper">
                      <input
                        type={showPassword ? "text" : "password"}
                        className="auth-input"
                        placeholder={authMode === 'login' ? "••••••••" : "Mínimo 6 caracteres"}
                        autoComplete={authMode === 'login' ? "current-password" : "new-password"}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                        disabled={isLoading || successMsg}
                      />
                      <button
                        type="button"
                        className="auth-toggle-password"
                        onClick={() => setShowPassword(!showPassword)}
                        aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
                      >
                        {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                      </button>
                    </div>
                    {authMode === 'login' && (
                      <div className="auth-forgot-link-wrapper">
                        <button
                          type="button"
                          className="auth-forgot-link"
                          onClick={handleSwitchToForgot}
                          disabled={isLoading}
                        >
                          ¿Olvidaste tu contraseña?
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {authMode === 'register' && (
                  <div className="auth-form-group">
                    <label className="auth-label">
                      <Lock size={18} />
                      <span>Confirmar Contraseña</span>
                    </label>
                    <div className="auth-input-wrapper">
                      <input
                        type={showConfirmPassword ? "text" : "password"}
                        className="auth-input"
                        placeholder="Repite tu contraseña"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        required
                        disabled={isLoading || successMsg}
                      />
                      <button
                        type="button"
                        className="auth-toggle-password"
                        onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                        aria-label={showConfirmPassword ? "Ocultar confirmación de contraseña" : "Mostrar confirmación de contraseña"}
                      >
                        {showConfirmPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                      </button>
                    </div>
                  </div>
                )}

                {authMode === 'register' && (
                  <div className="auth-form-group">
                    <label className="auth-label">
                      <KeyRound size={18} />
                      <span>Código de Profesor</span>
                    </label>
                    <input
                      type="password"
                      className="auth-input"
                      placeholder="Ingresa el código proporcionado"
                      value={teacherCode}
                      onChange={(e) => setTeacherCode(e.target.value)}
                      required
                      disabled={isLoading || successMsg}
                    />
                  </div>
                )}


                <motion.button
                  type="submit"
                  className="auth-submit-button"
                  disabled={isLoading || successMsg}
                  whileHover={!isLoading && !successMsg ? { scale: 1.02 } : {}}
                  whileTap={!isLoading && !successMsg ? { scale: 0.98 } : {}}
                >
                  {isLoading ? (
                    <span className="auth-loading">
                      <div className="auth-spinner" />
                      {isSlowServer
                        ? 'Despertando servidor...'
                        : authMode === 'login' ? 'Ingresando...'
                        : authMode === 'register' ? 'Registrando...'
                        : 'Enviando...'}
                    </span>
                  ) : (
                    authMode === 'login' ? 'Ingresar'
                      : authMode === 'register' ? 'Crear Cuenta'
                      : 'Enviar enlace de recuperación'
                  )}
                </motion.button>
              </form>

              <div className="auth-modal-footer">
                <p className="auth-switch-text">
                  {authMode === 'forgot' ? (
                    <button
                      type="button"
                      className="auth-switch-button"
                      onClick={() => handleSwitchMode('login')}
                    >
                      ← Volver al inicio de sesión
                    </button>
                  ) : (
                    <>
                      {authMode === 'login' ? '¿No tienes cuenta?' : '¿Ya tienes cuenta?'}
                      {' '}
                      <button
                        type="button"
                        className="auth-switch-button"
                        onClick={() => handleSwitchMode(authMode === 'login' ? 'register' : 'login')}
                      >
                        {authMode === 'login' ? 'Regístrate' : 'Inicia sesión'}
                      </button>
                    </>
                  )}
                </p>
              </div>
        </div>}
      </div>
    </>
  );
}
