import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, catchError, of } from 'rxjs';
import { ResumenGeneralResponse, ResumenPedido } from '../models/resumen.model';
import { AuthService } from './auth.service';
import type { TableCell, TableRow } from 'docx';

@Injectable({
  providedIn: 'root'
})
export class ResumenService {

  private readonly apiUrl = '/backend/resumen-general.php';

  constructor(
    private http: HttpClient,
    private authService: AuthService
  ) {}

  /**
   * Obtiene las métricas generales y la lista de pedidos filtrados por mes y año.
   */
  getResumen(mes?: number, anio?: number): Observable<ResumenGeneralResponse> {
    const session = this.authService.getSession();
    const idUsuario = session?.id_usuario || '4';

    let params = `?id_usuario=${idUsuario}`;
    if (mes !== undefined && mes !== null) {
      params += `&mes=${mes}`;
    }
    if (anio !== undefined && anio !== null) {
      params += `&anio=${anio}`;
    }

    return this.http.get<ResumenGeneralResponse>(`${this.apiUrl}${params}`).pipe(
      catchError(err => {
        console.error('[ResumenService] Error al obtener resumen general:', err);
        return of({
          status: 'error',
          total_hoy: 0,
          total_mes: 0,
          total_mes_filtrado: 0,
          cantidad_pedidos: 0,
          mes: mes || new Date().getMonth() + 1,
          anio: anio || new Date().getFullYear(),
          pedidos: [],
          mensaje: 'No se pudo conectar con el servidor o consultar las métricas.'
        } as ResumenGeneralResponse);
      })
    );
  }

  /**
   * Formatea un número en formato moneda argentina ($15.400,00)
   */
  formatearMoneda(monto: number): string {
    return '$' + Number(monto || 0).toLocaleString('es-AR', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
  }

  /**
   * Formatea una fecha ISO o MySQL a string legible
   */
  formatearFecha(fecha: string): string {
    if (!fecha) return '-';
    const d = new Date(fecha);
    if (isNaN(d.getTime())) return fecha;
    return d.toLocaleString('es-AR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  /**
   * Genera y descarga un archivo .docx limpio y profesional con el desglose de pedidos
   * y la facturación total del mes seleccionado.
   */
  async descargarReporteWord(data: ResumenGeneralResponse, nombreMes: string): Promise<void> {
    // Importación dinámica de docx para optimización del bundle
    const {
      Document,
      Packer,
      Paragraph,
      TextRun,
      Table,
      TableRow,
      TableCell,
      WidthType,
      AlignmentType,
      BorderStyle,
      HeadingLevel,
      ShadingType
    } = await import('docx');

    const fechaGeneracion = new Date().toLocaleString('es-AR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });

    const estadosAceptados = ['Aceptado', 'Preparando', 'Entregado'];
    const pedidosValidos = (data.pedidos || []).filter(p => estadosAceptados.includes(p.estado));
    const totalFacturadoMes = data.total_mes_filtrado !== undefined
      ? data.total_mes_filtrado
      : pedidosValidos.reduce((acc, p) => acc + (p.total || 0), 0);

    // Bordes estándar para celdas de la tabla
    const borderSimple = {
      top: { style: BorderStyle.SINGLE, size: 1, color: 'D5C9BD' },
      bottom: { style: BorderStyle.SINGLE, size: 1, color: 'D5C9BD' },
      left: { style: BorderStyle.SINGLE, size: 1, color: 'D5C9BD' },
      right: { style: BorderStyle.SINGLE, size: 1, color: 'D5C9BD' }
    };

    const crearCeldaEncabezado = (texto: string, anchoPorcentaje: number): TableCell => {
      return new TableCell({
        width: { size: anchoPorcentaje, type: WidthType.PERCENTAGE },
        shading: { fill: '3D2B1F', type: ShadingType.CLEAR },
        children: [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [
              new TextRun({
                text: texto,
                bold: true,
                color: 'FFFFFF',
                size: 18
              })
            ]
          })
        ]
      });
    };

    // Encabezados de la tabla
    const tableHeaderRow = new TableRow({
      tableHeader: true,
      children: [
        crearCeldaEncabezado('#Pedido', 12),
        crearCeldaEncabezado('Fecha', 18),
        crearCeldaEncabezado('Cliente', 20),
        crearCeldaEncabezado('Pago', 14),
        crearCeldaEncabezado('Estado', 14),
        crearCeldaEncabezado('Total', 12),
        crearCeldaEncabezado('Desglose de Ítems', 10)
      ]
    });

    // Filas de pedidos
    const tableRows: TableRow[] = [tableHeaderRow];

    if (pedidosValidos.length === 0) {
      tableRows.push(
        new TableRow({
          children: [
            new TableCell({
              columnSpan: 7,
              borders: borderSimple,
              children: [
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  children: [
                    new TextRun({
                      text: 'No se encontraron pedidos aceptados para este período mensual.',
                      italics: true,
                      color: '666666'
                    })
                  ]
                })
              ]
            })
          ]
        })
      );
    } else {
      pedidosValidos.forEach((p: ResumenPedido, index: number) => {
        const esPar = index % 2 === 0;
        const colorFondo = esPar ? 'FFFFFF' : 'FBF8F5';

        // Detalle de ítems como texto multilínea
        let textoDetalles = 'Sin detalles';
        if (p.detalles && p.detalles.length > 0) {
          textoDetalles = p.detalles
            .map(d => `${d.cantidad}x ${d.nombre_producto} (${this.formatearMoneda(d.subtotal)})`)
            .join(', ');
        }

        const nombreCliente = p.nombre_completo ||
          [p.nombre_cliente, p.apellido_cliente].filter(Boolean).join(' ') ||
          'Cliente no registrado';

        const fila = new TableRow({
          children: [
            // #Pedido
            new TableCell({
              width: { size: 12, type: WidthType.PERCENTAGE },
              shading: { fill: colorFondo, type: ShadingType.CLEAR },
              borders: borderSimple,
              children: [
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  children: [new TextRun({ text: `#${p.id_pedido}`, bold: true, color: '3D2B1F' })]
                })
              ]
            }),
            // Fecha
            new TableCell({
              width: { size: 18, type: WidthType.PERCENTAGE },
              shading: { fill: colorFondo, type: ShadingType.CLEAR },
              borders: borderSimple,
              children: [
                new Paragraph({
                  children: [new TextRun({ text: this.formatearFecha(p.fecha), size: 18 })]
                })
              ]
            }),
            // Cliente
            new TableCell({
              width: { size: 20, type: WidthType.PERCENTAGE },
              shading: { fill: colorFondo, type: ShadingType.CLEAR },
              borders: borderSimple,
              children: [
                new Paragraph({
                  children: [
                    new TextRun({ text: nombreCliente, bold: true, size: 19 }),
                    ...(p.telefono_cliente ? [new TextRun({ text: `\nTel: ${p.telefono_cliente}`, size: 16, color: '666666' })] : []),
                    ...(p.correo_cliente ? [new TextRun({ text: `\n${p.correo_cliente}`, size: 16, color: '888888' })] : [])
                  ]
                })
              ]
            }),
            // Método de Pago
            new TableCell({
              width: { size: 14, type: WidthType.PERCENTAGE },
              shading: { fill: colorFondo, type: ShadingType.CLEAR },
              borders: borderSimple,
              children: [
                new Paragraph({
                  children: [
                    new TextRun({ text: p.metodo_pago || 'Efectivo', size: 18 }),
                    ...(p.alias_pago ? [new TextRun({ text: `\nAlias: ${p.alias_pago}`, size: 16, color: '6D28D9' })] : [])
                  ]
                })
              ]
            }),
            // Estado
            new TableCell({
              width: { size: 14, type: WidthType.PERCENTAGE },
              shading: { fill: colorFondo, type: ShadingType.CLEAR },
              borders: borderSimple,
              children: [
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  children: [
                    new TextRun({
                      text: p.estado,
                      bold: true,
                      size: 18,
                      color: p.estado === 'Cancelado' ? 'C0392B' : (p.estado === 'Aceptado' || p.estado === 'Confirmado' ? '1E7E44' : 'D35400')
                    })
                  ]
                })
              ]
            }),
            // Total
            new TableCell({
              width: { size: 12, type: WidthType.PERCENTAGE },
              shading: { fill: colorFondo, type: ShadingType.CLEAR },
              borders: borderSimple,
              children: [
                new Paragraph({
                  alignment: AlignmentType.RIGHT,
                  children: [new TextRun({ text: this.formatearMoneda(p.total), bold: true, color: '1E293B', size: 19 })]
                })
              ]
            }),
            // Desglose
            new TableCell({
              width: { size: 10, type: WidthType.PERCENTAGE },
              shading: { fill: colorFondo, type: ShadingType.CLEAR },
              borders: borderSimple,
              children: [
                new Paragraph({
                  children: [new TextRun({ text: textoDetalles, size: 16, color: '555555' })]
                })
              ]
            })
          ]
        });

        tableRows.push(fila);
      });

      // Fila final con Totales
      tableRows.push(
        new TableRow({
          children: [
            new TableCell({
              columnSpan: 5,
              shading: { fill: 'F3ECE4', type: ShadingType.CLEAR },
              borders: borderSimple,
              children: [
                new Paragraph({
                  alignment: AlignmentType.RIGHT,
                  children: [
                    new TextRun({
                      text: `TOTAL FACTURADO (${pedidosValidos.length} pedidos aceptados):`,
                      bold: true,
                      size: 20,
                      color: '3D2B1F'
                    })
                  ]
                })
              ]
            }),
            new TableCell({
              shading: { fill: 'F3ECE4', type: ShadingType.CLEAR },
              borders: borderSimple,
              children: [
                new Paragraph({
                  alignment: AlignmentType.RIGHT,
                  children: [
                    new TextRun({
                      text: this.formatearMoneda(totalFacturadoMes),
                      bold: true,
                      size: 22,
                      color: '1E7E44'
                    })
                  ]
                })
              ]
            }),
            new TableCell({
              shading: { fill: 'F3ECE4', type: ShadingType.CLEAR },
              borders: borderSimple,
              children: [new Paragraph('')]
            })
          ]
        })
      );
    }

    const tablaPedidos = new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: tableRows
    });

    // Construcción del documento docx
    const doc = new Document({
      sections: [
        {
          properties: {
            page: {
              margin: {
                top: 720,    // 0.5 pulgada
                right: 720,
                bottom: 720,
                left: 720
              }
            }
          },
          children: [
            // Título Principal
            new Paragraph({
              alignment: AlignmentType.CENTER,
              heading: HeadingLevel.TITLE,
              children: [
                new TextRun({
                  text: 'HELADOS JERA — REPORTE MENSUAL DE VENTAS',
                  bold: true,
                  size: 32,
                  color: '3D2B1F',
                  font: 'Arial'
                })
              ]
            }),
            new Paragraph({
              alignment: AlignmentType.CENTER,
              children: [
                new TextRun({
                  text: `Período: ${nombreMes.toUpperCase()} ${data.anio}`,
                  bold: true,
                  size: 24,
                  color: 'C69C6D'
                })
              ]
            }),
            new Paragraph({
              alignment: AlignmentType.CENTER,
              children: [
                new TextRun({
                  text: `Generado el: ${fechaGeneracion} por el Panel de Administración`,
                  italics: true,
                  size: 18,
                  color: '777777'
                })
              ]
            }),
            new Paragraph({ text: '' }), // Espacio

            // Resumen de Métricas Clave
            new Table({
              width: { size: 100, type: WidthType.PERCENTAGE },
              rows: [
                new TableRow({
                  children: [
                    new TableCell({
                      width: { size: 50, type: WidthType.PERCENTAGE },
                      shading: { fill: 'FDF8F3', type: ShadingType.CLEAR },
                      borders: borderSimple,
                      children: [
                        new Paragraph({
                          children: [
                            new TextRun({ text: 'TOTAL FACTURADO DEL MES SELECCIONADO\n', size: 18, color: '666666' }),
                            new TextRun({ text: this.formatearMoneda(totalFacturadoMes), bold: true, size: 28, color: '1E7E44' })
                          ]
                        })
                      ]
                    }),
                    new TableCell({
                      width: { size: 50, type: WidthType.PERCENTAGE },
                      shading: { fill: 'FDF8F3', type: ShadingType.CLEAR },
                      borders: borderSimple,
                      children: [
                        new Paragraph({
                          children: [
                            new TextRun({ text: 'CANTIDAD TOTAL DE PEDIDOS ACEPTADOS\n', size: 18, color: '666666' }),
                            new TextRun({ text: `${pedidosValidos.length} pedidos`, bold: true, size: 24, color: '3D2B1F' })
                          ]
                        })
                      ]
                    })
                  ]
                })
              ]
            }),
            new Paragraph({ text: '' }),

            // Subtítulo de Tabla
            new Paragraph({
              heading: HeadingLevel.HEADING_2,
              children: [
                new TextRun({
                  text: 'Desglose Cronológico de Pedidos',
                  bold: true,
                  size: 22,
                  color: '3D2B1F'
                })
              ]
            }),
            new Paragraph({ text: '' }),

            // Tabla de Pedidos
            tablaPedidos,

            new Paragraph({ text: '' }),
            // Pie de página o nota final
            new Paragraph({
              alignment: AlignmentType.CENTER,
              children: [
                new TextRun({
                  text: 'Documento generado automáticamente por el Sistema de Gestión — Helados Jera.',
                  size: 16,
                  italics: true,
                  color: '999999'
                })
              ]
            })
          ]
        }
      ]
    });

    // Empaquetar a Blob y disparar descarga en el navegador
    const blob = await Packer.toBlob(doc);
    const nombreArchivo = `Reporte_Facturacion_${nombreMes}_${data.anio}.docx`;

    const url = window.URL.createObjectURL(blob);
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = nombreArchivo;
    document.body.appendChild(enlace);
    enlace.click();
    document.body.removeChild(enlace);
    window.URL.revokeObjectURL(url);
  }
}
