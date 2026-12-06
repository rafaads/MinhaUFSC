import nextCoreWebVitals from "eslint-config-next/core-web-vitals";

const eslintConfig = [
  {
    ignores: [
      ".next/**",
      "node_modules/**",
      "scrapers/**",
      ".dev-db/**",
      "data/**",
      "curriculums/**",
      "components/ui/**",
    ],
  },
  ...nextCoreWebVitals,
];

export default eslintConfig;
