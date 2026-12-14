# 🛡️ Matriz de Gestión de Riesgos de Software — Sistema Jera
## Sistema Web de Gestión de Ventas y Control de Stock en Tiempo Real para Distribuidora Mayorista de Helados
**Proyecto de Graduación / Tesis Profesional**  
**Área:** Auditoría de Sistemas, Calidad de Software (QA) y Seguridad de la Información  
**Versión del Documento:** 1.0  
**Fecha:** Noviembre 2026  
**Entorno Tecnológico Analizado:** Frontend Angular 21 (SPA + SSR Express), API Backend PHP 8 / Apache (XAMPP), Base de Datos MariaDB/MySQL 10.4 (InnoDB), Server-Sent Events (SSE).

---

## 1. Matriz Integral de Riesgos del Sistema

| ID | Categoría | Descripción del Riesgo | Probabilidad (P) | Impacto (I) | Nivel de Riesgo (P x I) | Estrategia de Respuesta | Plan de Mitigación y Controles Implementados | Plan de Contingencia |
| :--- | :--- | :--- | :---: | :---: | :---: | :---: | :--- | :--- |
| **RSG-01** | **Integridad de Datos / Stock** | **Condición de carrera (Race Condition) en ventas concurrentes de stock residual crítico en `pedidos.php`.**<br>*Causa raíz:* Llegada simultánea de peticiones `POST /backend/pedidos.php` de múltiples clientes mayoristas solicitando las últimas unidades de un mismo sabor.<br>*Consecuencia:* Sobrevendida de mercadería, generación de stock negativo o inconsistencias en baldes/cajas de helado. | 3 | 4 | **12 — Alto [10-16]** | **Mitigar** | Implementación de transacciones atómicas con bloqueo pesimista en base de datos (`SELECT ... FOR UPDATE`) o actualización atómica condicionada: `UPDATE productos SET stock = stock - :cant WHERE id_producto = :id AND stock >= :cant`. Si `rowCount() === 0`, ejecución inmediata de `PDO::rollBack()` y respuesta HTTP 409 Conflict. | Notificación emergente al cliente informando que el producto se agotó en el instante previo a confirmar; el pedido revierte automáticamente los ítems afectados y sugiere sabores alternativos de la misma categoría. |
| **RSG-02** | **Integridad de Datos / Stock** | **Desincronización de stock en carritos de compras activos ante cambios del inventario (`Stale Cart State`).**<br>*Causa raíz:* Modificación inline del stock por el administrador en `cargar-productos.ts` o compras de terceros mientras otro cliente mantiene ítems abiertos en el `Carrito Drawer`.<br>*Consecuencia:* Frustración del cliente al llegar al paso final de pago, rechazo abrupto de órdenes y discrepancia visual con el catálogo. | 4 | 3 | **12 — Alto [10-16]** | **Mitigar** | Revalidación automática del stock disponible en tres instancias clave: al abrir el Drawer (`carrito.service.ts`), al presionar "Continuar al Pago" y en la confirmación definitiva en backend. Bloqueo de incremento en frontend cuando `cantidad >= item.stock`. | El checkout detecta la reducción de stock y actualiza automáticamente la cantidad en el carrito al máximo disponible, emitiendo un aviso toast: *"El stock disponible cambió a X unidades; se ajustó tu carrito automáticamente"*. |
| **RSG-03** | **Integridad de Datos / Stock** | **Restitución duplicada o inconsistente de inventario ante cancelaciones concurrentes (`cambiar-estado-pedido.php`).**<br>*Causa raíz:* Ejecución múltiple o desordenada del cambio de estado a 'Cancelado' por desconexiones o doble clic en el panel admin.<br>*Consecuencia:* Inflación artificial del stock físico en el depósito de helados por reingreso doble de productos a la base de datos. | 2 | 4 | **8 — Medio [5-9]** | **Evitar** | Control estricto de máquina de estados en base de datos. La devolución de stock solo se efectúa si el estado actual es estrictamente distinto de 'Cancelado' dentro de una transacción serializada: `UPDATE pedidos SET estado = 'Cancelado' WHERE id_pedido = :id AND estado != 'Cancelado'`. Verificación de filas afectadas antes de restituir. | Auditoría de inventario cruzando la sumatoria de compras en `detallepedido` versus el stock actual en `productos`. Ajuste manual mediante el editor de stock inline en `/cargar-productos` si se detecta discrepancia. |
| **RSG-04** | **Técnico / Arquitectura** | **Pérdida de eventos en tiempo real y desincronización de nuevos pedidos en el panel de despacho (`SSE` en `pedidos.php`).**<br>*Causa raíz:* Cortes transitorios de conectividad o desbordamiento del bucle `sleep(5)` en conexiones HTTP unidireccionales.<br>*Consecuencia:* El operario no visualiza nuevos pedidos mayoristas en su pantalla, provocando retrasos críticos en la preparación y pérdida de cadena de frío en helados listos. | 4 | 4 | **16 — Alto [10-16]** | **Mitigar** | Mecanismo de reconexión con backoff exponencial (5s, 10s, 20s, 40s, 80s) implementado en `pedido.service.ts`. Evento de fin controlado (`event: end`) cada 60 segundos para renovación limpia de la conexión. Emisión periódica de comentarios `: keep-alive\n\n` para prevenir cierres por timeout en proxies y routers. | Botón manual "🔄 Sincronizar Pedidos" en la cabecera de `admin.html` que ejecuta una consulta HTTP GET REST estándar con lista completa de pedidos pendientes si el indicador visual de conexión SSE se muestra en rojo (`🔴 Sin conexión`). |
| **RSG-05** | **Técnico / Arquitectura** | **Saturación de procesos worker en el servidor web Apache por conexiones SSE concurrentes (Connection Starvation).**<br>*Causa raíz:* Cada pestaña del panel administrativo abierta mantiene una conexión persistente ocupando un hilo worker de Apache en XAMPP.<br>*Consecuencia:* Bloqueo total de nuevas peticiones HTTP ordinarias (`login.php`, `productos.php`), provocando indisponibilidad del sitio para los clientes. | 3 | 4 | **12 — Alto [10-16]** | **Mitigar** | Limitación estricta de conexiones SSE: solo se permite una conexión activa por usuario administrador autenticado. Cierre automático de la instancia `EventSource` en el ciclo de vida `ngOnDestroy()` al navegar a otra pestaña. En producción, delegación del streaming a un servidor ASGI/Node.js o configuración de Nginx con `proxy_buffering off`. | En caso de degradación severa en el servidor local, deshabilitar temporalmente el parámetro `?stream=1` y activar un polling periódico liviano cada 30 segundos mediante `rxjs timer()` como mecanismo de degradación elegante. |
| **RSG-06** | **Seguridad de la Información** | **Vulneración de control de acceso por suplantación de identidad (BOLA / IDOR en endpoints de `carrito.php` y `pedidos.php`).**<br>*Causa raíz:* Confianza ciega en el parámetro `id_usuario` enviado en el cuerpo JSON o query string sin cotejarlo criptográficamente con el token de sesión.<br>*Consecuencia:* Un usuario malicioso puede vaciar o alterar carritos ajenos, ver facturas de otros clientes mayoristas o crear órdenes a nombre de terceros. | 4 | 5 | **20 — Crítico [17-25]** | **Mitigar** | Eliminación del parámetro `id_usuario` proveniente de la entrada del cliente. La identidad del usuario y su rol deben extraerse única y obligatoriamente del token JWT firmado con HMAC-SHA256 verificado en servidor por `auth_helper.php` (`verificarUsuarioAutenticado`). Rechazo con HTTP 401/403 ante cualquier discrepancia. | Bloqueo preventivo de la IP agresora, invalidación masiva de sesiones comprometidas y revisión de registros en `pedidos` para detectar órdenes fraudulentas generadas en el período. |
| **RSG-07** | **Seguridad de la Información** | **Fuga de información comercial sensible y PII por fallo lógico de autorización (Fall-Through en reportes).**<br>*Causa raíz:* Estructura condicional defectuosa en `resumen-general.php` y `usuarios-compras.php` que omite el bloqueo si la petición carece de cabeceras de autorización.<br>*Consecuencia:* Acceso público no autenticado a montos totales de facturación, volumen de ventas y datos personales de clientes (CUIL, dirección, teléfono, compras históricas). | 4 | 5 | **20 — Crítico [17-25]** | **Evitar** | Reescritura del bloque de autorización con política "Deny-by-Default" (rechazo por defecto): si el objeto usuario retornado por `verificarUsuarioAutenticado($pdo)` es nulo o su rol no es estrictamente `'Administrador'`, responder inmediatamente `HTTP 403 Forbidden` y finalizar ejecución con `exit()`. | Purgado de logs de acceso web para identificar qué direcciones IP descargaron información no autenticada, notificación interna de incidente y rotación preventiva de claves de acceso a base de datos. |
| **RSG-08** | **Seguridad de la Información** | **Exposición y compromiso de credenciales maestras hardcodeadas en código y control de versiones (Secret Leakage).**<br>*Causa raíz:* Presencia de contraseñas de aplicación de Google SMTP en `forgot-password.php` y clave fija de firma JWT en `auth_helper.php`.<br>*Consecuencia:* Falsificación de tokens JWT con permisos de Administrador, acceso ilegítimo al correo institucional de la distribuidora y compromiso total del sistema. | 5 | 4 | **20 — Crítico [17-25]** | **Evitar** | Extracción total de credenciales hacia variables de entorno seguras (`.env`) nunca versionadas. Generación de una clave criptográfica de 256 bits para `JWT_SECRET_KEY`. Actualización de `.gitignore` con la regla `.env*`. Revocación inmediata del Google App Password expuesto. Limpieza del árbol Git mediante `git-filter-repo`. | Revocación inmediata en la consola de seguridad de Google de la contraseña de aplicación comprometida. Invalidación de todos los tokens JWT emitidos forzando un nuevo inicio de sesión a todos los usuarios del sistema. |
| **RSG-09** | **Seguridad de la Información** | **Inyección de código malicioso en el navegador del administrador (Stored DOM XSS en `admin.ts`).**<br>*Causa raíz:* Uso de `ventana.document.write()` concatenando datos textuales del cliente (`clienteNombre`, `email`, `direccion`, `alias_pago`) sin sanitización en la generación del comprobante.<br>*Consecuencia:* Secuestro de sesión del administrador, robo del token alojado en `sessionStorage` y ejecución de acciones no autorizadas en el panel de control. | 3 | 4 | **12 — Alto [10-16]** | **Mitigar** | Función de sanitización y escape de entidades HTML (`&`, `<`, `>`, `"`, `'`) aplicada a todas las variables interpoladas en la plantilla del comprobante, o renderizado seguro delegando en el componente nativo Angular `app-comprobante` mediante enlace de propiedades (`[textContent]`), el cual neutraliza scripts por diseño. | Cierre forzoso de sesión del administrador, vaciado inmediato de `sessionStorage`, bloqueo del usuario cliente que registró el payload malicioso en su perfil y sanitización directa de la fila en la tabla `usuarios` o `pedidos`. |
| **RSG-10** | **Técnico / Arquitectura** | **Discrepancias en el cálculo de totales, promociones y redondeos entre cliente Angular y servidor PHP.**<br>*Causa raíz:* Desalineación en la precisión decimal de punto flotante en JavaScript versus la función `round(..., 2)` y tipos `DECIMAL(10,2)` en MySQL.<br>*Consecuencia:* Diferencias de centavos entre el monto visto en el checkout y la factura generada, reclamos comerciales o inconsistencias contables al cierre de caja. | 3 | 3 | **9 — Medio [5-9]** | **Mitigar** | El backend PHP es la **única fuente de verdad financiera**: los precios unitarios, porcentajes de oferta y subtotales son leídos y computados exclusivamente en el servidor durante la transacción del pedido (`pedidos.php:228-259`). El frontend actúa únicamente como visor estimado, sincronizando los totales finales contra la respuesta oficial de la API. | En caso de discrepancia menor por redondeo (< $0.05), el backend ajusta el centavo residual en la línea de descuento o total general, registrando un log de advertencia contable para auditoría interna. |
| **RSG-11** | **Operacional / Infraestructura** | **Fallo en la generación y exportación del Comprobante Fiscal en formato PDF/PNG (`html2canvas` / `jspdf`).**<br>*Causa raíz:* Bloqueos por políticas de origen cruzado de fuentes tipográficas externas (Google Fonts), extensiones de navegador que bloquean canvas o limitaciones de memoria en navegadores móviles.<br>*Consecuencia:* Imposibilidad de imprimir o enviar la constancia de entrega al transportista o cliente mayorista al momento de despachar el pedido. | 3 | 3 | **9 — Medio [5-9]** | **Mitigar** | Implementación de fallback nativo mediante estilos CSS `@media print` y diálogo directo de impresión del navegador (`window.print()`). Fuentes del sistema incrustadas como alternativa tipográfica segura. Generación server-side complementaria a través del endpoint `generar-comprobante.php` en HTML estándar. | Si las librerías cliente `html2canvas` / `jspdf` fallan, la interfaz conmuta automáticamente al enlace directo del comprobante HTML imprimible (`/backend/generar-comprobante.php?id=X`), permitiendo imprimir usando la función nativa del sistema operativo. |
| **RSG-12** | **Operacional / Infraestructura** | **Pérdida catastrófica de transacciones por ausencia de copias de seguridad automáticas de MySQL.**<br>*Causa raíz:* Dependencia de volcados SQL manuales en entornos locales XAMPP sin un plan formal de respaldo periódico programado.<br>*Consecuencia:* Pérdida irreparable de historial de ventas, cuentas corrientes de clientes mayoristas y catálogo en caso de falla de disco o corrupción de tablas InnoDB. | 3 | 5 | **15 — Alto [10-16]** | **Mitigar** | Configuración de un script automatizado en PowerShell / Batch ejecutado diariamente mediante el Programador de Tareas de Windows (Task Scheduler) que realiza `mysqldump --single-transaction --quick` de la base `heladeriajera`, comprimiendo y rotando copias durante 30 días con almacenamiento en unidad externa o nube (Google Drive / OneDrive). | Procedimiento documentado de recuperación ante desastres (Disaster Recovery): importación del último backup válido mediante CLI de MySQL (`mysql -u root heladeriajera < backup_YYYYMMDD.sql`) y conciliación de comprobantes físicos o recibos de caja del día en curso. |
| **RSG-13** | **Operacional / Infraestructura** | **Indisponibilidad del servidor local y colapso de base de datos en picos de demanda estacional (Temporada alta de helados).**<br>*Causa raíz:* Alta concurrencia simultánea en días de calor agotando el pool de conexiones de MySQL (`max_connections`) o el límite de memoria de PHP (`memory_limit = 128M`).<br>*Consecuencia:* Errores HTTP 500 / 504, bloqueo de compras mayoristas y pérdida de pedidos clave en los días de mayor facturación del año. | 3 | 4 | **12 — Alto [10-16]** | **Mitigar** | Optimización de configuración de MySQL en `my.ini` (`max_connections = 250`, `innodb_buffer_pool_size = 512M`) y PHP en `php.ini` (`memory_limit = 256M`). Creación de índices compuestos en tablas transaccionales (`idx_pedidos_fecha_estado` en `pedidos`). Desactivación de consultas pesadas sin límites. | Guía de reinicio rápido de servicios XAMPP para el operador de guardia; script de diagnóstico `health_check.php` para monitorear el consumo de RAM/conexiones antes de alcanzar el punto de saturación. |
| **RSG-14** | **Negocio / Usuario** | **Errores de digitación en la carga masiva de stock, precios o sabores por parte de los operarios (`cargar-productos.ts`).**<br>*Causa raíz:* Errores humanos de tipeo (ej. agregar un cero de más en el precio o confundir unidades por bulto) o uso indebido del almacenamiento volátil en `localStorage`.<br>*Consecuencia:* Venta de helados a precios irrisorios o sobrefacturación a clientes mayoristas, generando disputas comerciales y desajustes de inventario. | 4 | 3 | **12 — Alto [10-16]** | **Mitigar** | Validaciones reactivas de rango en Angular: alertas si el precio supera los umbrales históricos habituales (+/- 50%). Confirmación explícita mediante modal antes de guardar productos con precios anómalos. La tarjeta "Vista Previa en Vivo (Live Preview)" refleja el producto idéntico a cómo lo verá el cliente, facilitando la detección visual de errores antes de pulsar guardar. | Funcionalidad de desactivación inmediata con el switch toggle "Publicar/Ocultar" en la grilla de productos, permitiendo dar de baja un sabor visible erróneo en menos de 2 segundos sin borrar su registro de la base de datos. |
| **RSG-15** | **Negocio / Usuario** | **Resistencia al cambio y demoras operativas en la adopción del panel digital por operarios de despacho.**<br>*Causa raíz:* Costumbre del personal del local a gestionar despachos mediante cuadernos físicos, notas de voz o chats informales de WhatsApp.<br>*Consecuencia:* Pedidos confirmados que no son atendidos a tiempo, duplicación de despachos o reclamos por falta de notificación del estado del envío. | 3 | 3 | **9 — Medio [5-9]** | **Mitigar** | Diseño de interfaz altamente intuitivo con contraste visual distintivo, alertas sonoras ante nuevos pedidos SSE, semáforos de stock con códigos de color universales (verde, naranja, amarillo, rojo) y flujo de aceptación en un solo clic ("✅ Aceptar Pedido"). Manual de usuario ilustrado incorporado en la documentación del sistema. | Capacitación asistida de 2 semanas durante la puesta en marcha con un operador líder capacitado (chaperone); mantenimiento de un canal de soporte directo con el equipo técnico para resolver dudas operativas en tiempo real. |

---

## 2. Criterios de Evaluación y Metodología (Leyenda Técnica)

Para la confección de la presente matriz se adoptó el estándar internacional **ISO/IEC 27005 (Gestión de Riesgos de Seguridad de la Información)** y las directrices de calidad de software de **ISO/IEC 25010**, clasificando los eventos según su probabilidad de ocurrencia e impacto negativo sobre la operación de la distribuidora.

### 2.1. Escala de Probabilidad (P)

| Nivel | Denominación | Criterio de Ocurrencia y Frecuencia Estimada |
| :---: | :--- | :--- |
| **1** | **Muy Baja** | Evento sumamente improbable; requiere circunstancias extraordinarias o anomalías técnicas imprevistas. |
| **2** | **Baja** | Poco probable; podría suceder de forma aislada en períodos prolongados de operación. |
| **3** | **Media** | Probabilidad moderada; puede manifestarse ocasionalmente bajo condiciones normales de trabajo. |
| **4** | **Alta** | Altamente probable; existen precedentes o condiciones en el código/entorno que facilitan su ocurrencia recurrente. |
| **5** | **Muy Alta** | Casi certeza; ocurrirá sistemáticamente durante la operación cotidiana a menos que se apliquen controles correctivos inmediatos. |

### 2.2. Escala de Impacto (I)

| Nivel | Denominación | Criterio de Severidad sobre el Sistema y el Negocio |
| :---: | :--- | :--- |
| **1** | **Insignificante** | Sin impacto en la continuidad operativa; errores estéticos o advertencias menores que no afectan la funcionalidad. |
| **2** | **Menor** | Molestias leves a usuarios u operarios; no se detiene la venta ni se compromete la integridad del stock. |
| **3** | **Moderado** | Afectación parcial de funcionalidades secundarias; demoras tolerables en el despacho o reclamos subsanables. |
| **4** | **Mayor** | Daño sustancial: sobreventa de stock físico, pérdida temporal de pedidos, vulneración de datos comerciales o caída del servicio. |
| **5** | **Catastrófico** | Compromiso total del sistema: pérdida irrecuperable de la base de datos, robo masivo de credenciales maestras o suspensión legal/financiera. |

### 2.3. Rangos de Criticidad del Riesgo ($P \times I$)

El nivel de riesgo se obtiene mediante el producto vectorial de Probabilidad por Impacto, segmentando las acciones correctivas en cuatro niveles de atención:

$$\text{Nivel de Riesgo} = \text{Probabilidad (P)} \times \text{Impacto (I)}$$

| Rango Numérico | Nivel de Criticidad | Prioridad y Plazo de Respuesta |
| :---: | :---: | :--- |
| **1 a 4** | 🟢 **Bajo** | Riesgo tolerable. Se aplican procedimientos operativos estándar y monitoreo rutinario. |
| **5 a 9** | 🟡 **Medio** | Requiere mitigación planificada dentro del ciclo de sprint actual o mejoras de control secundario. |
| **10 a 16** | 🟠 **Alto** | Atención prioritaria. Demanda la implementación de controles técnicos específicos antes del paso a producción. |
| **17 a 25** | 🔴 **Crítico** | Inaceptable. Detención de puesta en marcha hasta que la causa raíz sea completamente mitigada o erradicada. |

---

## 3. Mapa de Calor Textual y Resumen Ejecutivo

A continuación, se resume la distribución de los 15 riesgos identificados según su criticidad inherente, facilitando la priorización gerencial y académica durante la evaluación del proyecto de tesis:

```
                      MATRIZ DE IMPACTO vs. PROBABILIDAD (SISTEMA JERA)
      ┌─────────────────────────────────────────────────────────────────────────────┐
      │  5: Catastrófico  │             │             │   RSG-12    │ RSG-06, 07  │
      │                   │             │             │             │             │
   I  │  4: Mayor         │             │   RSG-03    │ RSG-01, 05  │ RSG-04, 08  │
   M  │                   │             │             │ RSG-09, 13  │             │
   P  │  3: Moderado      │             │             │ RSG-10, 11  │ RSG-02, 14  │
   A  │                   │             │             │ RSG-15      │             │
   C  │  2: Menor         │             │             │             │             │
   T  │                   │             │             │             │             │
   O  │  1: Insignificante│             │             │             │             │
      └─────────────────────────────────────────────────────────────────────────────┘
                                1: Muy Baja    2: Baja       3: Media      4: Alta       5: Muy Alta
                                                PROBABILIDAD
```

### Agrupación por Nivel de Criticidad:

* 🔴 **Riesgos Críticos [Score 17 - 25] (3 Riesgos — 20%):**
  * `RSG-06`: Vulneración de control de acceso BOLA/IDOR por suplantación de `id_usuario`.
  * `RSG-07`: Fuga de información por fallo de Fall-Through en `resumen-general.php` y `usuarios-compras.php`.
  * `RSG-08`: Compromiso de credenciales maestras y secretos criptográficos en código y Git.
  * *Acción obligatoria:* Corrección arquitectónica inmediata de autenticación basada en tokens JWT validados del lado del servidor antes de permitir cualquier operación de datos.

* 🟠 **Riesgos Altos [Score 10 - 16] (8 Riesgos — 53.3%):**
  * `RSG-01`: Condición de carrera en compras concurrentes con stock residual crítico.
  * `RSG-02`: Desincronización de stock en carritos de compra activos frente a modificaciones de inventario.
  * `RSG-04`: Pérdida de eventos SSE y desincronización de nuevos pedidos en el panel de despacho.
  * `RSG-05`: Saturación de procesos worker en Apache por conexiones SSE persistentes.
  * `RSG-09`: Vulnerabilidad de Stored DOM XSS en la emisión de comprobantes en el panel administrativo.
  * `RSG-12`: Pérdida de transacciones por ausencia de copias de seguridad automáticas en MySQL.
  * `RSG-13`: Indisponibilidad del servidor en picos de demanda estacional (temporada alta de helados).
  * `RSG-14`: Errores humanos de tipeo en la carga de inventario y precios en `cargar-productos.ts`.
  * *Acción obligatoria:* Controles de concurrencia atómica en MySQL, validaciones reactivas en Angular, sanitización de plantillas de impresión y automatización de respaldos en el sistema operativo.

* 🟡 **Riesgos Medios [Score 5 - 9] (4 Riesgos — 26.7%):**
  * `RSG-03`: Restitución duplicada de stock ante cancelaciones concurrentes.
  * `RSG-10`: Discrepancias menores de centavos por redondeos o promociones concurrentes.
  * `RSG-11`: Fallo de conversión de comprobantes mediante `html2canvas` / `jspdf`.
  * `RSG-15`: Resistencia operativa y demoras en la adopción del panel digital por parte del personal.
  * *Acción obligatoria:* Aplicación de reglas de idempotencia, consolidación del backend como única fuente de verdad contable y jornadas de capacitación operativa con acompañamiento asistido.

* 🟢 **Riesgos Bajos [Score 1 - 4] (0 Riesgos en estado inicial):**
  * Ninguno de los riesgos inherentes identificados en el sistema transaccional califica inicialmente como trivial o despreciable, lo cual respalda la pertinencia y rigurosidad del análisis para un sistema comercial con impacto económico directo.

---

## 4. Conclusión Académica para el Tribunal Evaluador

La presente Matriz de Riesgos demuestra que el proyecto **Sistema Jera** trasciende una implementación académica básica, abordando con madurez profesional los desafíos de la ingeniería de software moderna: concurrencia atómica de stock perecedero, comunicación reactiva en tiempo real (SSE), seguridad de la información defensiva y resiliencia de la infraestructura transaccional. La aplicación de los planes de mitigación propuestos garantiza la continuidad operativa, la integridad financiera y la viabilidad técnica del sistema en el entorno comercial real de una distribuidora mayorista de helados.
