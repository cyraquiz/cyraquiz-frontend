export const SITE_URL = "https://cyraquiz-frontend.vercel.app";

const DEFAULT_DESCRIPTION =
  "Crea, comparte y juega quizzes interactivos en tiempo real con IA. Sin instalaciones ni cuentas obligatorias para estudiantes.";

const EXACT_ROUTES = {
  "/": {
    title: "CYRAQuiz | Quizzes interactivos en tiempo real con IA",
    description: DEFAULT_DESCRIPTION,
    robots: "index, follow",
  },
  "/join": {
    title: "Unirse a una partida | CYRAQuiz",
    description:
      "Ingresa el código PIN de 6 dígitos y únete al quiz en vivo desde cualquier dispositivo.",
    robots: "index, follow",
  },
  "/banco": {
    title: "Banco público de quizzes | CYRAQuiz",
    description:
      "Explora e importa quizzes listos para usar creados por docentes en CYRAQuiz.",
    robots: "index, follow",
  },
  "/ghost": {
    title: "Modo Fantasma | CYRAQuiz",
    description: DEFAULT_DESCRIPTION,
    robots: "noindex, nofollow",
  },
  "/host": {
    title: "Mis exámenes | CYRAQuiz",
    description: DEFAULT_DESCRIPTION,
    robots: "noindex, nofollow",
  },
  "/tareas": {
    title: "Mis tareas | CYRAQuiz",
    description: DEFAULT_DESCRIPTION,
    robots: "noindex, nofollow",
  },
  "/reset-password": {
    title: "Restablecer contraseña | CYRAQuiz",
    description: DEFAULT_DESCRIPTION,
    robots: "noindex, nofollow",
  },
  "/student-login": {
    title: "Cuenta de estudiante | CYRAQuiz",
    description: DEFAULT_DESCRIPTION,
    robots: "noindex, nofollow",
  },
  "/student-history": {
    title: "Mi historial | CYRAQuiz",
    description: DEFAULT_DESCRIPTION,
    robots: "noindex, nofollow",
  },
};

const PREFIX_ROUTES = [
  ["/edit/", "Editor de examen | CYRAQuiz"],
  ["/room/", "Sala de espera | CYRAQuiz"],
  ["/host-game/", "Partida en vivo | CYRAQuiz"],
  ["/game/", "Respondiendo quiz | CYRAQuiz"],
  ["/student/lobby/", "Esperando inicio | CYRAQuiz"],
  ["/podium/", "Podio final | CYRAQuiz"],
  ["/reports/", "Análisis de partida | CYRAQuiz"],
  ["/asignacion/", "Tarea asignada | CYRAQuiz"],
];

export function getRouteMeta(pathname = "/") {
  const normalized = pathname.length > 1 ? pathname.replace(/\/+$/, "") : "/";
  const canonical = `${SITE_URL}${normalized === "/" ? "/" : normalized}`;

  if (EXACT_ROUTES[normalized]) {
    return { ...EXACT_ROUTES[normalized], canonical };
  }

  for (const [prefix, title] of PREFIX_ROUTES) {
    if (normalized.startsWith(prefix)) {
      return {
        title,
        description: DEFAULT_DESCRIPTION,
        robots: "noindex, nofollow",
        canonical,
      };
    }
  }

  return {
    title: "CYRAQuiz | Quizzes interactivos en tiempo real con IA",
    description: DEFAULT_DESCRIPTION,
    robots: "noindex, nofollow",
    canonical,
  };
}
