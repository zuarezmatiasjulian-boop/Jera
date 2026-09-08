# 🧪 Informe de Pruebas — Control de Stock
## Sistema: Helados Jera | Fecha: 2026-09-08

---

## 📋 Resumen Ejecutivo

> [!IMPORTANT]
> Las pruebas se realizaron mediante **análisis estático exhaustivo** del código fuente (frontend Angular + backend PHP + schema SQL). Se identificaron **3 fallos críticos** y **2 fallos menores** que deben corregirse antes de habilitar operaciones de compra real.

### Resultado General

| Estado | Cantidad |
|--------|----------|
| ✅ PASÓ | 10 |
| ❌ FALLÓ | 5 |

---

## 🏗️ Arquitectura Revisada

### Archivos analizados

| Capa | Archivo |
|------|---------|
| Backend | [`productos.php`](file:///d:/Descargas/Jera/backend/productos.php) |
| Backend | [`carrito.php`](file:///d:/Descargas/Jera/backend/carrito.php) |
| Schema | [`heladeriajera.sql`](file:///d:/Descargas/Jera/backend/heladeriajera.sql) |
| Migración | [`stock_publicado_migration.sql`](file:///d:/Descargas/Jera/backend/stock_publicado_migration.sql) |
| Frontend | [`cargar-productos.ts`](file:///d:/Descargas/Jera/src/app/cargar-productos/cargar-productos.ts) |
| Frontend | [`carrito.ts`](file:///d:/Descargas/Jera/src/app/carrito/carrito.ts) |
| Frontend | [`productos.ts`](file:///d:/Descargas/Jera/src/app/productos/productos.ts) |
| Servicios | [`carrito.service.ts`](file:///d:/Descargas/Jera/src/app/services/carrito.service.ts) |
| Servicios | [`producto-admin.service.ts`](file:///d:/Descargas/Jera/src/app/services/producto-admin.service.ts) |
| Servicios | [`auth.service.ts`](file:///d:/Descargas/Jera/src/app/services/auth.service.ts) |
| Modelos | [`carrito.model.ts`](file:///d:/Descargas/Jera/src/app/models/carrito.model.ts) |
| Modelos | [`producto-admin.model.ts`](file:///d:/Descargas/Jera/src/app/models/producto-admin.model.ts) |
| Guards | [`admin.guard.ts`](file:///d:/Descargas/Jera/src/app/guards/admin.guard.ts) |
| Guards | [`cliente.guard.ts`](file:///d:/Descargas/Jera/src/app/guards/cliente.guard.ts) |
| Rutas | [`app.routes.ts`](file:///d:/Descargas/Jera/src/app/app.routes.ts) |

---

## 📊 Tabla de Resultados

| ID | Prueba | Resultado Obtenido | Estado |
|----|--------|--------------------|--------|
| ST-01 | Crear producto con stock inicial | El formulario de `/cargar-productos` **NO persiste en la BD** — solo guarda en `localStorage` | ❌ FALLÓ |
| ST-02 | Modificar stock (10→20→5) | PUT a backend funciona; validaciones en frontend y backend correctas | ✅ PASÓ |
| ST-03 | Stock cero | Backend valida; UI oculta botón "Agregar"; muestra "🔴 Sin stock" | ✅ PASÓ |
| ST-04 | Cantidad superior al stock | Backend rechaza en POST y PUT; frontend bloquea botón + | ✅ PASÓ |
| ST-05 | Agregar al carrito | Subtotal = precio × cantidad; calculado correctamente | ✅ PASÓ |
| ST-06 | Aumentar cantidad desde carrito | Frontend valida contra `item.stock`; backend revalida en PUT | ✅ PASÓ |
| ST-07 | Disminuir cantidad | Frontend impide < 1; subtotales se actualizan; total general correcto | ✅ PASÓ |
| ST-08 | Eliminar del carrito | DELETE por `id_carrito` + `id_usuario`; producto no se afecta en BD | ✅ PASÓ |
| ST-09 | Admin modifica stock con producto en carrito | El carrito **NO detecta el cambio de stock en tiempo real** | ❌ FALLÓ |
| ST-10 | Producto no publicado | Admin sigue viendo; `?publicados=1` filtra para cliente; botón deshabilitado si `stock=0` | ✅ PASÓ |
| ST-11 | No contaminación entre productos | Cada PUT usa `id_producto` específico; no hay contaminación | ✅ PASÓ |
| ST-12 | Datos inválidos en stock | Backend y frontend validan: vacío, negativo, decimal, texto | ⚠️ PASÓ PARCIAL |
| ST-13 | Persistencia tras recarga/logout | Stock en BD es persistente; sesión en `sessionStorage` se pierde al cerrar pestaña | ⚠️ PASÓ PARCIAL |
| ST-14 | Seguridad por rol en backend | PUT a `productos.php` valida rol en BD; carrito.php valida rol 'Cliente' | ✅ PASÓ |
| ST-15 | Única fuente de verdad para stock | Productos de BD usan stock real; **productos hardcodeados tienen `DEFAULT_STOCK = 50`** | ❌ FALLÓ |

---

## 🔴 Fallos Detallados

---

### ❌ ST-01 — Crear producto con stock inicial

**Descripción:** El formulario de `/cargar-productos` pide nombre, descripción, precio y emoji, pero **no tiene campo de stock ni campo "publicado"** en el formulario de carga.

**Resultado esperado:** El producto se guarda en la BD con stock = 10 y publicado = TRUE.

**Resultado obtenido:** El formulario guarda el producto **únicamente en `localStorage`** (ver [`cargar-productos.ts` líneas 183-186](file:///d:/Descargas/Jera/src/app/cargar-productos/cargar-productos.ts#L183-L186)):

```typescript
this.productosUsuario.push(nuevoProducto);
localStorage.setItem('custom_products', JSON.stringify(this.productosUsuario));
```

El producto **nunca llega a la base de datos**. Estos productos aparecen en una tabla separada llamada "Pendientes de sincronización" (ver [`cargar-productos.html` líneas 295-341](file:///d:/Descargas/Jera/src/app/cargar-productos/cargar-productos.html#L295-L341)).

**¿Por qué falla?**
- `productos.php` no tiene endpoint POST para insertar nuevos productos, solo GET y PUT.
- El formulario no llama a ningún API; solo escribe en `localStorage`.
- No hay campo de `stock` en el formulario.
- No hay campo de `publicado` en el formulario.

**Archivos involucrados:**
- [`cargar-productos.ts`](file:///d:/Descargas/Jera/src/app/cargar-productos/cargar-productos.ts) — método `guardarProducto()` (líneas 155-191)
- [`cargar-productos.html`](file:///d:/Descargas/Jera/src/app/cargar-productos/cargar-productos.html) — formulario (líneas 30-127)
- [`productos.php`](file:///d:/Descargas/Jera/backend/productos.php) — falta endpoint POST

> [!CAUTION]
> Este es el fallo más grave. La creación de productos desde el panel de administrador no persiste en la base de datos. Los productos que el cliente ve en `/productos` provenientes del backend deben haber sido insertados directamente en la BD (por phpMyAdmin u otra herramienta), no desde el formulario del sistema.

---

### ❌ ST-09 — Admin modifica stock con producto en carrito activo

**Descripción:** Si el cliente ya tiene un producto en el carrito con cantidad 6, y el admin baja el stock a 4, el carrito no detecta el cambio hasta que el cliente intente **modificar la cantidad** manualmente.

**Resultado esperado:** El sistema detecta que el stock bajó de 6 a 4 y notifica al cliente.

**Resultado obtenido:**

El carrito usa `item.stock` que fue cargado **en el momento en que se abrió el carrito** (o cuando `cargarCarrito()` fue llamado). Si el admin modifica el stock después de eso, el `item.stock` que el frontend tiene sigue siendo el valor antiguo.

**Flujo del problema:**
1. Cliente abre carrito → `cargarCarrito()` → `item.stock = 10`
2. Admin baja stock a 4 en la BD
3. Cliente intenta subir cantidad: el frontend valida contra `item.stock = 10` (valor cacheado), **no contra el stock real = 4**
4. El backend en el PUT de carrito **SÍ revalida** contra la BD, por lo tanto rechazará si la cantidad > 4

**¿Dónde falla exactamente?**
- El frontend muestra `item.stock = 10` (desactualizado) en el carrito
- El botón "+" solo se deshabilita cuando `cantidad >= item.stock` (cacheado)
- NO hay revalidación automática del stock al recargar el carrito
- NO hay mensaje que diga "el stock de este producto cambió"

**El backend sí rechaza la operación**, pero el usuario no recibe un mensaje claro y preventivo.

**Archivos involucrados:**
- [`carrito.ts`](file:///d:/Descargas/Jera/src/app/carrito/carrito.ts) — método `aumentarCantidad()` (líneas 103-124): valida contra `item.stock` cacheado
- [`carrito.html`](file:///d:/Descargas/Jera/src/app/carrito/carrito.html) — línea 142: `[disabled]="item.cantidad >= item.stock"` usa stock cacheado
- [`carrito.service.ts`](file:///d:/Descargas/Jera/src/app/services/carrito.service.ts) — `actualizarCantidad()` (líneas 106-132): actualiza localmente sin re-fetch

> [!WARNING]
> Si el cliente ya tiene 6 en el carrito y el admin baja el stock a 4, el cliente podría **intentar confirmar una compra con cantidad > stock real**. La protección del backend existe en las operaciones de modificación de cantidad, pero NO existe en un hipotético endpoint de "confirmar pedido" (que actualmente está deshabilitado con `disabled`).

---

### ❌ ST-15 — Única fuente de verdad para el stock

**Descripción:** Los productos visibles en `/productos` son una mezcla de dos fuentes de datos distintas con stocks incompatibles.

**Resultado esperado:** Todos los productos que el cliente puede agregar al carrito tienen su stock gestionado desde la BD.

**Resultado obtenido:** [`productos.ts` líneas 71-86](file:///d:/Descargas/Jera/src/app/productos/productos.ts#L71-L86):

```typescript
// Stock estimado por defecto (se usa si no hay backend)
const DEFAULT_STOCK = 50;

const DEFAULT_PRODUCTS: Product[] = [
  { id: 'def-2', name: 'Chocolate Premium', ..., stock: DEFAULT_STOCK },
  { id: 'def-7', name: 'Chocolate con Almendras', ..., stock: DEFAULT_STOCK },
  ...
];
```

Los 9 productos hardcodeados (`def-1` a `def-9`) tienen:
- `stock = 50` (siempre, no viene de la BD)
- IDs tipo `"def-2"` que **no existen en la tabla `productos`**
- Cuando se intenta agregarlos al carrito, el método `extraerIdNumerico()` retorna `null` y muestra: `"Este producto aún no está disponible en el sistema. Contactá con el local."`

**Consecuencia:** Hay una brecha entre lo que el cliente ve (9 productos con stock ficticio de 50) y lo que puede realmente comprar (solo los productos existentes en la BD).

**Archivos involucrados:**
- [`productos.ts`](file:///d:/Descargas/Jera/src/app/productos/productos.ts) — `DEFAULT_PRODUCTS` y `DEFAULT_STOCK` (líneas 71-86)
- [`productos.ts`](file:///d:/Descargas/Jera/src/app/productos/productos.ts) — `loadProducts()` (líneas 165-189): mezcla BD local + hardcoded
- [`productos.ts`](file:///d:/Descargas/Jera/src/app/productos/productos.ts) — `extraerIdNumerico()` (líneas 333-344): retorna `null` para `def-*`

---

### ⚠️ ST-12 — Datos inválidos (PASÓ PARCIAL)

**Lo que sí funciona:**
- Backend rechaza: negativos (HTTP 422), texto no-numérico (HTTP 422), decimales (HTTP 422)
- Frontend `validarStock()` rechaza: vacío, NaN, no-entero, negativo

**Problema encontrado:** El input HTML en [`cargar-productos.html` línea 231](file:///d:/Descargas/Jera/src/app/cargar-productos/cargar-productos.html#L231):
```html
<input type="number" ... min="0" step="1">
```
El atributo `step="1"` en un `<input type="number">` no impide que el usuario **escriba manualmente** `1.5` en algunos navegadores antes de que el servicio valide. La validación de frontend y backend lo captura, pero el UX no es inmediato.

**Archivos involucrados:**
- [`cargar-productos.html`](file:///d:/Descargas/Jera/src/app/cargar-productos/cargar-productos.html) — línea 231
- [`producto-admin.service.ts`](file:///d:/Descargas/Jera/src/app/services/producto-admin.service.ts) — `validarStock()` (líneas 77-92)

---

### ⚠️ ST-13 — Persistencia (PASÓ PARCIAL)

**Lo que sí funciona:**
- Stock en BD persiste correctamente (es una tabla MySQL)
- Recargar la página mantiene el stock (el admin recarga `productosDB` en `ngOnInit`)

**Problema encontrado:** La sesión del usuario usa `sessionStorage` ([`auth.service.ts` líneas 21-29](file:///d:/Descargas/Jera/src/app/services/auth.service.ts#L21-L29)):
- `sessionStorage` se borra al cerrar la pestaña/ventana del navegador
- Si el usuario cierra la pestaña, pierde la sesión aunque no haya hecho "Cerrar Sesión"
- Esto es comportamiento esperado y documentado, pero significa que hay que **iniciar sesión nuevamente** para verificar el stock — no afecta el stock en sí

**Archivos involucrados:**
- [`auth.service.ts`](file:///d:/Descargas/Jera/src/app/services/auth.service.ts) — uso de `sessionStorage` en lugar de `localStorage`

---

## ✅ Pruebas que Pasaron — Detalles

### ST-02 — Modificar stock ✅
- Backend PUT en [`productos.php` líneas 94-189](file:///d:/Descargas/Jera/backend/productos.php#L94-L189): valida rol Administrador, verifica que el producto existe, valida entero ≥ 0, actualiza la BD.
- Frontend [`cargar-productos.ts` `guardarStock()`](file:///d:/Descargas/Jera/src/app/cargar-productos/cargar-productos.ts#L267-L297): muestra `✅ Stock actualizado` y actualiza `p.stock` localmente.

### ST-03 — Stock cero ✅
- Frontend [`productos.html` línea 168](file:///d:/Descargas/Jera/src/app/productos/productos.html#L168): muestra `🔴 Sin stock`
- Selector de cantidad oculto (`*ngIf="p.stock > 0"`, línea 172)
- Botón "Agregar" deshabilitado (`[disabled]="p.stock === 0"`, línea 185)
- Producto sigue apareciendo en el admin y para el cliente (no se oculta)

### ST-04 — Superar stock ✅
- Backend POST ([`carrito.php` líneas 183-191](file:///d:/Descargas/Jera/backend/carrito.php#L183-L191)): `if ($cantidad > $producto['stock']) → HTTP 422`
- Backend PUT ([`carrito.php` líneas 260-268](file:///d:/Descargas/Jera/backend/carrito.php#L260-L268)): `if ($cantidad > $producto['stock']) → HTTP 422`
- Frontend: botón `+` deshabilitado con `[disabled]="(p.cantidadSeleccionada ?? 1) >= p.stock"`

### ST-05 — Carrito calcula correctamente ✅
- Backend GET calcula `subtotal = precio * cantidad` en SQL ([`carrito.php` línea 95](file:///d:/Descargas/Jera/backend/carrito.php#L95))
- Frontend recalcula localmente: `totalGeneral = items.reduce((acc, i) => acc + i.precio_unitario * i.cantidad, 0)` ([`carrito.service.ts` líneas 20-22](file:///d:/Descargas/Jera/src/app/services/carrito.service.ts#L20-L22))
- La template muestra `${{ formatPrice(item.precio_unitario * item.cantidad) }}`

### ST-06 — Aumentar cantidad respeta stock ✅
- [`carrito.ts` líneas 103-109](file:///d:/Descargas/Jera/src/app/carrito/carrito.ts#L103-L109): si `nuevaCantidad > item.stock`, muestra error y no llama al backend
- Backend también revalida en PUT

### ST-07 — Disminuir cantidad ✅
- [`carrito.ts` líneas 126-130](file:///d:/Descargas/Jera/src/app/carrito/carrito.ts#L126-L130): si `cantidad <= 1`, muestra mensaje y devuelve sin hacer nada
- Subtotales reactivos por computed signals

### ST-08 — Eliminar del carrito ✅
- DELETE a `/backend/carrito.php` con `id_carrito + id_usuario`
- Backend verifica que el ítem pertenece al usuario antes de borrar
- Frontend filtra el item del signal: `_items.update(items => items.filter(i => i.id_carrito !== id_carrito))`
- Producto en tabla `productos` no se toca

### ST-10 — Producto no publicado ✅
- Cliente usa `GET /backend/productos.php?publicados=1`
- Backend filtra con `AND p.publicado = 1`
- Admin usa `GET /backend/productos.php` (sin filtro) → ve todos
- Toggle en admin hace PUT con `{ publicado: 0 o 1 }`, validado en backend

### ST-11 — No contaminación entre productos ✅
- Cada PUT lleva `id_producto` específico
- SQL: `UPDATE productos SET stock = :stock WHERE id_producto = :id`
- No hay UPDATE masivo ni sin WHERE

### ST-14 — Seguridad por rol en backend ✅
- **productos.php PUT**: llama `verificarAdministrador()` → consulta la BD para verificar el rol real
- **carrito.php** (GET, POST, PUT, DELETE): llama `verificarCliente()` → verifica rol 'Cliente' en BD
- Los guards de Angular (`adminGuard`, `clienteGuard`) protegen las rutas del frontend
- Un cliente que intente `PUT /backend/productos.php` sin ser Administrador recibe `HTTP 403`
- Un Administrador que intente usar el carrito recibe `HTTP 403`

---

## 🔍 Observaciones Adicionales

### Sobre el flujo de creación de productos
El sistema actual tiene **dos flujos desconectados**:

1. **Formulario en `/cargar-productos`** → guarda en `localStorage` → aparece en tabla "Pendientes de sincronización" → **no llega a la BD**
2. **Sección "Gestión de productos en BD"** → carga productos que YA existen en la BD (creados manualmente por phpMyAdmin u otra herramienta) → permite gestionar stock y publicado

Esto significa que para la **prueba ST-01** (crear producto "Chocolate" con stock 10, publicado=TRUE) el formulario existente **no puede completarla** — habría que insertar el registro directamente en la BD.

### Sobre ST-09 y la protección real

Si bien el backend rechaza operaciones inválidas, el flujo para la prueba 9 es:

```
Stock en BD: 4
item.stock cacheado en el carrito del cliente: 10 (antiguo)
Cliente puede presionar "+" hasta llegar a 10 en la UI
Al presionar "+" la 5ta vez (de 4 a 5), el backend RECHAZA → muestra error
```

La protección existe pero es reactiva (el backend rechaza), no proactiva (el frontend no advierte del cambio).

---

## 📋 Resumen Final

| ID | Prueba | Estado | Criticidad |
|----|--------|--------|------------|
| ST-01 | Crear producto con stock desde el formulario | ❌ FALLÓ | 🔴 CRÍTICO |
| ST-02 | Modificar stock (10→20→5) | ✅ PASÓ | — |
| ST-03 | Stock cero | ✅ PASÓ | — |
| ST-04 | Cantidad superior al stock | ✅ PASÓ | — |
| ST-05 | Carrito calcula correctamente | ✅ PASÓ | — |
| ST-06 | Aumentar cantidad respeta stock | ✅ PASÓ | — |
| ST-07 | Disminuir cantidad | ✅ PASÓ | — |
| ST-08 | Eliminar del carrito | ✅ PASÓ | — |
| ST-09 | Admin modifica stock con carrito activo | ❌ FALLÓ | 🟡 MODERADO |
| ST-10 | Producto no publicado | ✅ PASÓ | — |
| ST-11 | No contaminación entre productos | ✅ PASÓ | — |
| ST-12 | Datos inválidos | ⚠️ PARCIAL | 🟡 MENOR |
| ST-13 | Persistencia | ⚠️ PARCIAL | 🟡 MENOR |
| ST-14 | Seguridad por rol en backend | ✅ PASÓ | — |
| ST-15 | Única fuente de verdad del stock | ❌ FALLÓ | 🔴 CRÍTICO |

---

> *Informe generado por análisis estático de código — Antigravity IDE — Jera Stock Testing — 2026-09-08*
