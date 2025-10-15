# Copilot Instructions for AI Coding Agents

This document provides concise, actionable instructions to help AI coding agents quickly understand and work with the project.

## 1. Project Overview

- **Architecture:** This is a modern React application built with Vite. The project leverages Supabase for backend services and uses a modular structure:
  - `src/`: Contains the main codebase
    - `App.jsx` & `main.jsx`: Bootstrapping and root component setup
    - `contexts/AuthContext.jsx`: Manages user authentication state
    - `pages/`: Contains route-specific views (e.g., `Dashboard.jsx`, `Login.jsx`, `Signup.jsx`)
    - `components/`: Reusable UI components, including `ProtectedRoute.jsx` for route protection and `layout/AppLayout.jsx` for consistent page layout
    - `assets/`: Static assets used across the application
  - Configuration files such as `vite.config.js`, `eslint.config.js`, and `package.json` for build and dependency management.

## 2. Developer Workflows

- **Building & Running:** Use the Vite development server to run the project. Example command:
  ```bash
  npm run dev
  ```
- **Linting & Formatting:** ESLint is configured via `eslint.config.js`. Ensure code style is maintained according to project conventions.
- **Debugging:** Source maps are enabled in Vite for easier debugging. Key entry points include `main.jsx` and `App.jsx`.
- **Testing:** Functionality tied to authentication and route protection can be manually tested using the provided pages (e.g., `Login.jsx` and `ProtectedRoute.jsx`).

## 3. Project-Specific Conventions

- **Component Patterns:**
  - **ProtectedRoute:** Handles access control for restricted pages. Look in `components/ProtectedRoute.jsx` for implementation specifics.
  - **Layouts:** Common page structure defined in `components/layout/AppLayout.jsx` should be used for consistent design.
- **Data Flow & State Management:** Auth state managed by `contexts/AuthContext.jsx` is central. Use this context to drive component behavior across the application.
- **Integration Points:**
  - Supabase integration is centralized in `src/supabaseClient.js`. This file is crucial for data fetching, authentication, and real-time updates.
  - External dependencies and environment-specific variables are defined in `package.json` and configuration files.

## 4. Tips for AI Agents

- Focus initial analysis on `src/App.jsx`, `src/main.jsx`, and `src/contexts/AuthContext.jsx` to understand the application flow.
- When generating new features, follow the established file and folder conventions in the `pages` and `components` directories.
- Emphasize clear component separation and reuse, especially for UI elements in `components/ui/`.
- Reference specific patterns seen in files like `components/ProtectedRoute.jsx` for security and route protection designs.

*Please review these instructions and provide feedback if there are any unclear or incomplete areas that need further elaboration.*
