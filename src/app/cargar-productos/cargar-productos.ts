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
  category?: string;
  subcategory?: string;
  id_categoria?: number;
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
  categoriaSeleccionada: string = 'Cremas Heladas';
  subcategoriaSeleccionada: string = 'Chocolates';
  emojiSeleccionado: string = '🍦';
  esDestacado: boolean = false;

  // Categorías predefinidas (Esquema DER `categorias`)
  categoriasDisponibles: string[] = [
    'Cremas Heladas',
    'Sorbetes & Frutales',
    'Paletas & Bombones',
    'Postres Helados',
    'Especialidades'
  ];
  mostrarCustomCategoria: boolean = false;
  nuevaCategoriaText: string = '';

  // Subcategorías predefinidas (Grupos para organización del menú)
  subcategoriasDisponibles: string[] = [
    'Chocolates',
    'Dulces de Leche',
    'Frutales',
    'Cremas',
    'Especiales'
  ];
  mostrarCustomSubcategoria: boolean = false;
  nuevaSubcategoriaText: string = '';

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
      this.emojiSeleccionado = this.emojiPersonalizado.trim().substring(0, 4);
    }
  }

  onCategoriaSelectChange(): void {
    if (this.categoriaSeleccionada === 'NUEVA_CATEGORIA') {
      this.mostrarCustomCategoria = true;
    } else {
      this.mostrarCustomCategoria = false;
    }
  }

  agregarNuevaCategoria(): void {
    const catText = this.nuevaCategoriaText.trim();
    if (!catText) return;
    if (!this.categoriasDisponibles.includes(catText)) {
      this.categoriasDisponibles.push(catText);
    }
    this.categoriaSeleccionada = catText;
    this.mostrarCustomCategoria = false;
    this.nuevaCategoriaText = '';
  }

  onSubcategoriaSelectChange(): void {
    if (this.subcategoriaSeleccionada === 'NUEVA_SUBCATEGORIA') {
      this.mostrarCustomSubcategoria = true;
    } else {
      this.mostrarCustomSubcategoria = false;
    }
  }

  agregarNuevaSubcategoria(): void {
    const subText = this.nuevaSubcategoriaText.trim();
    if (!subText) return;
    if (!this.subcategoriasDisponibles.includes(subText)) {
      this.subcategoriasDisponibles.push(subText);
    }
    this.subcategoriaSeleccionada = subText;
    this.mostrarCustomSubcategoria = false;
    this.nuevaSubcategoriaText = '';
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
    if (this.mostrarCustomCategoria && this.nuevaCategoriaText.trim()) {
      this.agregarNuevaCategoria();
    }
    if (this.mostrarCustomSubcategoria && this.nuevaSubcategoriaText.trim()) {
      this.agregarNuevaSubcategoria();
    }
    if (!this.categoriaSeleccionada || this.categoriaSeleccionada === 'NUEVA_CATEGORIA') {
      this.errorMsg = 'Debes seleccionar o ingresar una categoría válida.';
      return;
    }
    if (!this.subcategoriaSeleccionada || this.subcategoriaSeleccionada === 'NUEVA_SUBCATEGORIA') {
      this.errorMsg = 'Debes seleccionar o ingresar una subcategoría válida.';
      return;
    }

    const nuevoProducto: Product = {
      id: 'custom-' + Date.now(),
      name: this.nombre.trim(),
      description: this.descripcion.trim(),
      price: this.precio,
      category: this.categoriaSeleccionada,
      subcategory: this.subcategoriaSeleccionada,
      emoji: this.emojiSeleccionado,
      isFeatured: this.esDestacado
    };

    this.productosUsuario.push(nuevoProducto);
    
    if (typeof window !== 'undefined' && window.localStorage) {
      localStorage.setItem('custom_products', JSON.stringify(this.productosUsuario));
    }

    this.successMsg = '¡Producto, categoría y subcategoría cargados exitosamente!';
    
    // Limpiar formulario
    this.nombre = '';
    this.descripcion = '';
    this.precio = null;
    this.categoriaSeleccionada = 'Cremas Heladas';
    this.subcategoriaSeleccionada = 'Chocolates';
    this.emojiSeleccionado = '🍦';
    this.esDestacado = false;
    this.emojiPersonalizado = '';
    this.mostrarCustomEmojiInput = false;
    this.mostrarCustomCategoria = false;
    this.nuevaCategoriaText = '';
    this.mostrarCustomSubcategoria = false;
    this.nuevaSubcategoriaText = '';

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
