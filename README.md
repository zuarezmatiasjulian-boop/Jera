# HeladeriaApp

This project was generated using [Angular CLI](https://github.com/angular/angular-cli) version 21.2.5.

## ⚙️ Setup inicial (primera vez que clonás el repo)

> Este paso es **obligatorio** antes de correr el proyecto.

El proxy al backend PHP usa una configuración local que **no se sube a Git**, ya que cada desarrollador puede tener el proyecto en distinta carpeta dentro de `htdocs` de XAMPP.

### 1. Copiá el template de entorno

```bash
cp .env.example .env.local
```

### 2. Editá `.env.local` con tu ruta local

| Variable | Descripción | Tu valor |
|---|---|---|
| `BACKEND_TARGET` | URL base de XAMPP para el proyecto | `http://localhost/TuCarpetaEnHtdocs` |
| `BACKEND_PATH_PREFIX` | Subcarpeta donde están los PHP | `/backend` o vacío |

**Ejemplos:**

```bash
# Si tus PHP están en htdocs/Jera/backend/
BACKEND_TARGET=http://localhost/Jera
BACKEND_PATH_PREFIX=/backend

# Si tus PHP están en htdocs/sistema-ventas/ (sin subcarpeta)
BACKEND_TARGET=http://localhost/sistema-ventas
BACKEND_PATH_PREFIX=
```

### 3. Asegurate de que XAMPP esté corriendo

- ✅ Apache activo
- ✅ MySQL activo
- ✅ Los archivos PHP de `backend/` copiados en tu carpeta de htdocs

---

## Development server

To start a local development server, run:

```bash
npm start
```

Once the server is running, open your browser and navigate to `http://localhost:4200/`. The application will automatically reload whenever you modify any of the source files.


## Code scaffolding

Angular CLI includes powerful code scaffolding tools. To generate a new component, run:

```bash
ng generate component component-name
```

For a complete list of available schematics (such as `components`, `directives`, or `pipes`), run:

```bash
ng generate --help
```

## Building

To build the project run:

```bash
ng build
```

This will compile your project and store the build artifacts in the `dist/` directory. By default, the production build optimizes your application for performance and speed.

## Running unit tests

To execute unit tests with the [Vitest](https://vitest.dev/) test runner, use the following command:

```bash
ng test
```

## Running end-to-end tests

For end-to-end (e2e) testing, run:

```bash
ng e2e
```

Angular CLI does not come with an end-to-end testing framework by default. You can choose one that suits your needs.

## Additional Resources

For more information on using the Angular CLI, including detailed command references, visit the [Angular CLI Overview and Command Reference](https://angular.dev/tools/cli) page.
