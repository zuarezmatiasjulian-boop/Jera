# 🍨 Diagrama de Secuencia — JERA (Heladería App)

> Sistema: Angular 21 (Frontend) + PHP (Backend REST/SSE) + MySQL (Base de datos)

---

## 1. Autenticación (Login)

```mermaid
sequenceDiagram
    actor Cliente
    participant LoginComponent as LoginComponent<br/>(Angular)
    participant AuthService as AuthService<br/>(Angular)
    participant Proxy as Dev Proxy<br/>(Angular)
    participant LoginPHP as login.php<br/>(PHP/XAMPP)
    participant DB as MySQL<br/>(usuarios)

    Cliente->>LoginComponent: Ingresa correo + contraseña
    LoginComponent->>LoginPHP: POST /backend/login.php<br/>{correo, contrasena}
    LoginPHP->>DB: SELECT * FROM usuarios WHERE LOWER(correo)=?
    DB-->>LoginPHP: fila usuario

    alt Usuario no encontrado
        LoginPHP-->>LoginComponent: 404 USUARIO_NO_ENCONTRADO
        LoginComponent-->>Cliente: ❌ Muestra error
    else Contraseña incorrecta
        LoginPHP-->>LoginComponent: 401 CONTRASENA_INCORRECTA
        LoginComponent-->>Cliente: ❌ Muestra error
    else Rol no válido
        LoginPHP-->>LoginComponent: 403 ROL_NO_AUTORIZADO
        LoginComponent-->>Cliente: ❌ Muestra error
    else Login exitoso
        LoginPHP->>LoginPHP: generarTokenAuth() → JWT
        LoginPHP-->>LoginComponent: 200 {token, id_usuario, nombre, rol...}
        LoginComponent->>AuthService: setSession(user)
        AuthService->>AuthService: sessionStorage.setItem(token, rol, ...)
        LoginComponent-->>Cliente: ✅ Redirige según rol<br/>(Admin → /admin | Cliente → /)
    end
```

---

## 2. Guard de Rutas (Protección Admin)

```mermaid
sequenceDiagram
    actor Usuario
    participant Router as Angular Router
    participant AdminGuard as adminGuard
    participant AuthService as AuthService
    participant AdminComp as AdminComponent

    Usuario->>Router: Navega a /admin (o /dashboard)
    Router->>AdminGuard: canActivate()
    AdminGuard->>AuthService: isAdministrador()
    AuthService->>AuthService: getRol() → sessionStorage

    alt Es Administrador
        AdminGuard-->>Router: true ✅
        Router->>AdminComp: Renderiza componente
    else No está logueado
        AdminGuard->>Router: navigate(['/login'])
        AdminGuard-->>Router: false ❌
    else Es Cliente (logueado pero sin permisos)
        AdminGuard->>Router: navigate(['/'])
        AdminGuard-->>Router: false ❌
    end
```

---

## 3. Flujo Cliente — Agregar al Carrito y Confirmar Pedido

```mermaid
sequenceDiagram
    actor Cliente
    participant ProductosComp as ProductosComponent
    participant CarritoService as CarritoService<br/>(Angular)
    participant CarritoDrawer as CarritoDrawer<br/>(Offcanvas)
    participant CarritoPHP as carrito.php
    participant PedidoService as PedidoService
    participant PedidoPHP as pedidos.php
    participant DB as MySQL

    %% Cargar productos
    Cliente->>ProductosComp: Visita /productos
    ProductosComp->>CarritoPHP: GET /backend/carrito.php?id_usuario=X
    CarritoPHP->>DB: SELECT * FROM carrito WHERE id_usuario=X
    DB-->>CarritoPHP: items del carrito
    CarritoPHP-->>CarritoService: {status:"success", data:[...]}
    CarritoService->>CarritoService: _items.set(enriched) + emoji

    %% Agregar producto
    Cliente->>ProductosComp: Click "Agregar al carrito"
    ProductosComp->>CarritoService: agregarProducto(id_producto, cantidad)
    CarritoService->>CarritoPHP: POST /backend/carrito.php<br/>{id_usuario, id_producto, cantidad}
    CarritoPHP->>DB: INSERT/UPDATE carrito
    DB-->>CarritoPHP: OK
    CarritoPHP-->>CarritoService: {status:"success"}
    CarritoService->>CarritoService: cargarCarrito() → recarga datos
    CarritoService->>CarritoService: openDrawer()
    CarritoService-->>CarritoDrawer: 📬 isDrawerOpen = true

    %% Modificar cantidad en drawer
    Cliente->>CarritoDrawer: Cambia cantidad
    CarritoDrawer->>CarritoService: actualizarCantidad(id_carrito, cantidad)
    CarritoService->>CarritoPHP: PUT /backend/carrito.php<br/>{id_carrito, id_usuario, cantidad}
    CarritoPHP->>DB: UPDATE carrito SET cantidad=?
    DB-->>CarritoPHP: OK
    CarritoPHP-->>CarritoService: {status:"success"}
    CarritoService->>CarritoService: _items.update() local (sin re-fetch)

    %% Confirmar pedido
    Cliente->>CarritoDrawer: Click "Confirmar pedido"
    CarritoDrawer->>PedidoService: crearPedido({id_usuario, items, metodo_pago})
    PedidoService->>PedidoPHP: POST /backend/pedidos.php<br/>{id_usuario, items, metodo_pago}
    PedidoPHP->>DB: Verifica rol=Cliente
    PedidoPHP->>DB: SELECT precio/stock FROM productos (valida precios del backend)

    alt Stock insuficiente
        PedidoPHP-->>PedidoService: 409 Stock insuficiente
        PedidoService-->>CarritoDrawer: ❌ Error mensaje
    else Pedido válido
        PedidoPHP->>DB: BEGIN TRANSACTION
        PedidoPHP->>DB: INSERT INTO pedidos (estado='Pendiente')
        PedidoPHP->>DB: INSERT INTO detallepedido (×items)
        PedidoPHP->>DB: UPDATE productos SET stock=stock-cantidad (atómico)
        PedidoPHP->>DB: DELETE FROM carrito WHERE id_usuario=X
        PedidoPHP->>DB: COMMIT
        PedidoPHP-->>PedidoService: 201 {id_pedido, total}
        PedidoService-->>CarritoDrawer: ✅ Pedido #N confirmado
        CarritoService->>CarritoService: limpiarEstadoLocal()
    end
```

---

## 4. Flujo Admin — Monitoreo por SSE y Aceptar Pedido

```mermaid
sequenceDiagram
    actor Admin
    participant AdminComp as AdminComponent
    participant PedidoService as PedidoService<br/>(Angular)
    participant PedidoPHP as pedidos.php<br/>(SSE stream)
    participant DB as MySQL
    participant ComprobanteComp as ComprobanteComponent

    %% Iniciar SSE
    Admin->>AdminComp: Navega a /admin
    AdminComp->>PedidoService: iniciarSSE()
    PedidoService->>PedidoPHP: GET /backend/pedidos.php?stream=1&id_usuario=X
    Note over PedidoPHP: Content-Type: text/event-stream<br/>Bucle cada 5s por 60s máximo

    loop Polling cada 5 segundos
        PedidoPHP->>DB: SELECT * FROM pedidos JOIN usuarios ORDER BY fecha DESC LIMIT 50
        DB-->>PedidoPHP: pedidos[]
        PedidoPHP-->>PedidoService: event: pedidos\ndata: {pedidos:[...]}
        PedidoService->>PedidoService: ngZone.run() → _nuevoPedido$.next()
        PedidoService-->>AdminComp: nuevoPedido$ emite lista actualizada
        AdminComp-->>Admin: 🔔 Actualiza tabla de pedidos
    end

    alt Stream finaliza (60s)
        PedidoPHP-->>PedidoService: event: end
        PedidoService->>PedidoService: cerrarSSE() → sseRetryCount=0
        PedidoService->>PedidoService: setTimeout 1s → iniciarSSE()
    else Error de conexión
        PedidoService->>PedidoService: sseRetryCount++
        PedidoService->>PedidoService: Backoff exponencial (5s,10s,20s...) → reintentar
    end

    %% Aceptar pedido
    Admin->>AdminComp: Click "Aceptar" en pedido #N
    AdminComp->>PedidoService: aceptarPedido(id_pedido)
    PedidoService->>PedidoPHP: POST /backend/pedidos.php?action=aceptar&id=N<br/>{id_usuario}
    PedidoPHP->>DB: Verifica rol=Administrador
    PedidoPHP->>DB: BEGIN TRANSACTION
    PedidoPHP->>DB: UPDATE pedidos SET estado='Aceptado'<br/>WHERE id_pedido=N AND estado='Pendiente'

    alt Pedido ya procesado
        PedidoPHP-->>PedidoService: 404 Pedido no encontrado o ya procesado
        PedidoService-->>AdminComp: ❌ Error
    else Aceptado con éxito
        PedidoPHP->>DB: COMMIT
        PedidoPHP->>DB: construirFactura() → JOIN pedidos+detallepedido+productos
        PedidoPHP->>DB: Verifica alertas de stock bajo (stock ≤ 5)
        PedidoPHP-->>PedidoService: 200 {factura, alertas_stock_bajo}
        PedidoService-->>AdminComp: ✅ Factura disponible
        AdminComp->>ComprobanteComp: Muestra comprobante/factura
        AdminComp-->>Admin: ⚠️ Alertas stock bajo (si las hay)
    end
```

---

## 5. Recuperación de Contraseña

```mermaid
sequenceDiagram
    actor Usuario
    participant ForgotComp as ResetPasswordComponent
    participant ForgotPHP as forgot-password.php
    participant PHPMailer as PHPMailer
    participant Email as 📧 Email del Usuario
    participant ResetPHP as reset-password.php
    participant DB as MySQL

    Usuario->>ForgotComp: Ingresa correo en /reset-password
    ForgotComp->>ForgotPHP: POST /backend/forgot-password.php {correo}
    ForgotPHP->>DB: Busca usuario por correo
    ForgotPHP->>DB: Genera token único + expiración (1h)
    ForgotPHP->>DB: UPDATE usuarios SET reset_token=?, reset_expires=?
    ForgotPHP->>PHPMailer: Envía email con link de reset
    PHPMailer->>Email: 📧 Link: /reset-password?token=XXXX
    ForgotPHP-->>ForgotComp: ✅ "Email enviado"

    Usuario->>ForgotComp: Abre link del email
    ForgotComp->>ResetPHP: POST /backend/reset-password.php {token, nueva_contrasena}
    ResetPHP->>DB: Valida token + expiración
    alt Token inválido o expirado
        ResetPHP-->>ForgotComp: ❌ Token inválido
    else Token válido
        ResetPHP->>DB: UPDATE usuarios SET contrasena=bcrypt(nueva) WHERE token=?
        ResetPHP->>DB: Limpia token y expiración
        ResetPHP-->>ForgotComp: ✅ Contraseña actualizada
        ForgotComp-->>Usuario: Redirige a /login
    end
```

---

## 6. Gestión de Productos (Admin — CRUD)

```mermaid
sequenceDiagram
    actor Admin
    participant CargarComp as CargarProductosComponent
    participant ProductoService as ProductoAdminService
    participant ProductosPHP as productos.php
    participant DB as MySQL

    %% Listar
    Admin->>CargarComp: Navega a /cargar-productos
    CargarComp->>ProductosPHP: GET /backend/productos.php
    ProductosPHP->>DB: SELECT * FROM productos ORDER BY id_producto DESC
    DB-->>ProductosPHP: lista productos
    ProductosPHP-->>CargarComp: {status:"success", data:[...]}

    %% Crear
    Admin->>CargarComp: Completa formulario + Submit
    CargarComp->>ProductoService: crearProducto(producto)
    ProductoService->>ProductosPHP: POST /backend/productos.php {nombre, precio, stock, ...}
    ProductosPHP->>DB: INSERT INTO productos
    DB-->>ProductosPHP: id_nuevo
    ProductosPHP-->>CargarComp: ✅ Producto creado

    %% Editar
    Admin->>CargarComp: Click "Editar" en producto
    CargarComp->>ProductoService: actualizarProducto(id, datos)
    ProductoService->>ProductosPHP: PUT /backend/productos.php {id_producto, ...}
    ProductosPHP->>DB: UPDATE productos SET ... WHERE id_producto=?
    DB-->>ProductosPHP: OK
    ProductosPHP-->>CargarComp: ✅ Producto actualizado

    %% Eliminar
    Admin->>CargarComp: Click "Eliminar"
    CargarComp->>ProductoService: eliminarProducto(id)
    ProductoService->>ProductosPHP: DELETE /backend/productos.php {id_producto}
    ProductosPHP->>DB: DELETE FROM productos WHERE id_producto=?
    DB-->>ProductosPHP: OK
    ProductosPHP-->>CargarComp: ✅ Producto eliminado
```

---

## Resumen de Actores y Componentes

| Actor/Capa | Tecnología | Responsabilidad |
|---|---|---|
| **Cliente / Admin** | Browser | Interacción usuario |
| **Angular Router** | Angular 21 | Navegación + Guards (auth/admin/cliente) |
| **Components** | Angular | UI: Login, Productos, CarritoDrawer, Admin, Dashboard |
| **Services** | Angular Signals + RxJS | Estado reactivo: AuthService, CarritoService, PedidoService |
| **Interceptors** | Angular HttpInterceptor | Agrega headers Authorization (JWT) a cada request |
| **Proxy** | Angular Dev Server | Redirige `/backend/*` → XAMPP local |
| **PHP Backend** | PHP 8+ / XAMPP | REST API + SSE stream |
| **MySQL** | MySQL via PDO | Persistencia: usuarios, productos, carrito, pedidos |
| **PHPMailer** | PHP Library | Envío de emails para recuperación de contraseña |

> **Flujos SSE:** El Admin Panel usa Server-Sent Events para recibir pedidos en tiempo real sin polling manual. El stream dura máx. 60s y se reconecta automáticamente con backoff exponencial (5s → 80s máx., hasta 5 reintentos).
