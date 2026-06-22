import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';

export interface Product {
  id: string;
  name: string;
  description: string;
  price: number;
  emoji: string;
  isFeatured?: boolean;
}

@Component({
  selector: 'app-cargar-productos',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './cargar-productos.html',
  styleUrl: './cargar-productos.css'
})
export class CargarProductosComponent implements OnInit {
  // Campos del formulario
  nombre: string = '';
  descripcion: string = '';
  precio: number | null = null;
  emojiSeleccionado: string = '🍦';
  esDestacado: boolean = false;

  // Lista de emojis sugeridos
  emojisSugeridos: string[] = ['🍦', '🍧', '🍨', '🍓', '🍫', '🥭', '🍋', '🫐', '🥜', '🍌', '🍒', '🍍', '🥥', '🍵', '🍪', '🍬'];
  mostrarCustomEmojiInput: boolean = false;
  emojiPersonalizado: string = '';

  // Lista de productos creados por el usuario
  productosUsuario: Product[] = [];

  // Mensajes de feedback
  errorMsg: string = '';
  successMsg: string = '';

  ngOnInit(): void {
    this.cargarProductos();
  }

  cargarProductos(): void {
    if (typeof window !== 'undefined' && window.localStorage) {
      const data = localStorage.getItem('custom_products');
      this.productosUsuario = data ? JSON.parse(data) : [];
    }
  }

  seleccionarEmoji(emoji: string): void {
    this.emojiSeleccionado = emoji;
    this.mostrarCustomEmojiInput = false;
  }

  activarEmojiPersonalizado(): void {
    this.mostrarCustomEmojiInput = true;
    if (this.emojiPersonalizado.trim()) {
      this.emojiSeleccionado = this.emojiPersonalizado.trim();
    }
  }

  onEmojiPersonalizadoChange(): void {
    if (this.emojiPersonalizado.trim()) {
      this.emojiSeleccionado = this.emojiPersonalizado.trim().substring(0, 4); // Limitar a emojis
    }
  }

  guardarProducto(event: Event): void {
    event.preventDefault();
    this.errorMsg = '';
    this.successMsg = '';

    if (!this.nombre.trim()) {
      this.errorMsg = 'El nombre del producto es obligatorio.';
      return;
    }
    if (!this.descripcion.trim()) {
      this.errorMsg = 'La descripción es obligatoria.';
      return;
    }
    if (this.precio === null || this.precio <= 0) {
      this.errorMsg = 'El precio debe ser un número mayor a 0.';
      return;
    }

    const nuevoProducto: Product = {
      id: 'custom-' + Date.now(),
      name: this.nombre.trim(),
      description: this.descripcion.trim(),
      price: this.precio,
      emoji: this.emojiSeleccionado,
      isFeatured: this.esDestacado
    };

    this.productosUsuario.push(nuevoProducto);
    
    if (typeof window !== 'undefined' && window.localStorage) {
      localStorage.setItem('custom_products', JSON.stringify(this.productosUsuario));
    }

    this.successMsg = '¡Producto creado exitosamente!';
    
    // Limpiar formulario
    this.nombre = '';
    this.descripcion = '';
    this.precio = null;
    this.emojiSeleccionado = '🍦';
    this.esDestacado = false;
    this.emojiPersonalizado = '';
    this.mostrarCustomEmojiInput = false;

    // Desaparecer mensaje de éxito
    setTimeout(() => {
      this.successMsg = '';
    }, 4000);
  }

  eliminarProducto(id: string): void {
    this.productosUsuario = this.productosUsuario.filter(p => p.id !== id);
    if (typeof window !== 'undefined' && window.localStorage) {
      localStorage.setItem('custom_products', JSON.stringify(this.productosUsuario));
    }
    this.successMsg = 'Producto eliminado.';
    setTimeout(() => {
      this.successMsg = '';
    }, 3000);
  }
}
