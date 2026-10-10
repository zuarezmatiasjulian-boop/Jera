// ============================================================
//  comprobante.component.ts
//  Componente standalone para previsualizar y descargar el
//  Comprobante / Presupuesto X como PDF o imagen PNG.
// ============================================================

import {
  Component, Input, ElementRef, ViewChild,
  OnInit, PLATFORM_ID, Inject
} from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { Factura } from '../models/pedido.model';

@Component({
  selector: 'app-comprobante',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './comprobante.html',
  styleUrl: './comprobante.css'
})
export class ComprobanteComponent implements OnInit {

  /** Datos de la factura/comprobante */
  @Input({ required: true }) factura!: Factura;

  /** ID del pedido (para el nombre del archivo descargado) */
  @Input() idPedido: number = 0;

  /** Referencia al contenedor DOM que se capturará */
  @ViewChild('comprobanteRef') comprobanteRef!: ElementRef<HTMLDivElement>;

  /** Número mínimo de filas en la tabla (para estética del recibo) */
  readonly MIN_ROWS = 8;

  /** Filas de relleno vacías */
  fillerRows: number[] = [];

  /** Estado de generación */
  generando = false;
  errorMsg  = '';

  private isBrowser: boolean;

  constructor(@Inject(PLATFORM_ID) platformId: Object) {
    this.isBrowser = isPlatformBrowser(platformId);
  }

  ngOnInit(): void {
    // Calcular filas de relleno para que la tabla siempre tenga MIN_ROWS
    const itemCount = this.factura?.items?.length ?? 0;
    const fillerCount = Math.max(0, this.MIN_ROWS - itemCount);
    this.fillerRows = Array(fillerCount).fill(0);
  }

  // ─── Helpers de formato ────────────────────────────────────

  formatPrice(n: number): string {
    return Number(n).toLocaleString('es-AR', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
  }

  formatFechaComprobante(fecha: string): string {
    if (!fecha) return '—';
    const d = new Date(fecha);
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const yyyy = d.getFullYear();
    return `${dd}/${mm}/${yyyy}`;
  }

  padLeft(num: number, size: number): string {
    return String(num).padStart(size, '0');
  }

  // ─── Descarga como PNG ────────────────────────────────────

  async descargarPNG(): Promise<void> {
    if (!this.isBrowser) return;
    this.generando = true;
    this.errorMsg  = '';

    try {
      const html2canvas = (await import('html2canvas')).default;
      const el = this.comprobanteRef.nativeElement;

      const canvas = await html2canvas(el, {
        scale: 2,           // mayor resolución
        useCORS: true,
        backgroundColor: '#ffffff',
        logging: false
      });

      const link = document.createElement('a');
      link.href     = canvas.toDataURL('image/png');
      link.download = `Factura_Pedido_${this.idPedido}.png`;
      link.click();
    } catch (err) {
      console.error('[Comprobante] Error al generar PNG:', err);
      this.errorMsg = 'No se pudo generar la imagen. Intentá de nuevo.';
    } finally {
      this.generando = false;
    }
  }

  // ─── Descarga como PDF ────────────────────────────────────

  async descargarPDF(): Promise<void> {
    if (!this.isBrowser) return;
    this.generando = true;
    this.errorMsg  = '';

    try {
      const html2canvas = (await import('html2canvas')).default;
      const { jsPDF }   = await import('jspdf');

      const el = this.comprobanteRef.nativeElement;

      const canvas = await html2canvas(el, {
        scale: 2,
        useCORS: true,
        backgroundColor: '#ffffff',
        logging: false
      });

      const imgData = canvas.toDataURL('image/png');

      // A4 en mm: 210 × 297
      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4'
      });

      const pageW  = pdf.internal.pageSize.getWidth();
      const pageH  = pdf.internal.pageSize.getHeight();
      const ratio  = canvas.height / canvas.width;
      const imgH   = pageW * ratio;

      // Si el comprobante es más alto que la página, se ajusta
      if (imgH <= pageH) {
        pdf.addImage(imgData, 'PNG', 0, 0, pageW, imgH);
      } else {
        // Dividir en páginas si supera A4
        let position = 0;
        let remaining = imgH;
        let first = true;
        while (remaining > 0) {
          if (!first) pdf.addPage();
          pdf.addImage(imgData, 'PNG', 0, -position, pageW, imgH);
          position  += pageH;
          remaining -= pageH;
          first = false;
        }
      }

      pdf.save(`Factura_Pedido_${this.idPedido}.pdf`);
    } catch (err) {
      console.error('[Comprobante] Error al generar PDF:', err);
      this.errorMsg = 'No se pudo generar el PDF. Intentá de nuevo.';
    } finally {
      this.generando = false;
    }
  }
}
