import { defineRailway, github, project, service } from "railway/iac";
// This repository manages only its own resources in the environment. Other
// repositories export their own partial name.
// See https://docs.railway.com/infrastructure-as-code#multi-repo-projects
export const partial = "frontend";
export default defineRailway(() => {
  const frontend = service("frontend", {
    source: github("eliascordeiro/olamundo-frontend", { branch: "main", checkSuites: false }),
    build: { buildEnvironment: "V3", builder: "DOCKERFILE", dockerfilePath: "Dockerfile" },
    replicas: { "us-east4-eqdc4a": 1 },
    domains: ["app.nexovarejo.space"],
  });

  return project("olamundo", {
    variables: { managed: false },
    resources: [frontend],
  });
});
