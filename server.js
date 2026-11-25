require('dotenv').config();
const express = require('express');
const path = require('path');
const multer = require('multer');
const Producto = require('./public/models/Producto');

const app = express();
const PORT = process.env.PORT || 3000;
const ADMIN_PASS = process.env.ADMIN_PASS || 'admin123';

// Almacenamiento en memoria para enviar directo a Supabase Storage
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 }, // Máximo 5 MB
  fileFilter: (req, file, cb) => {
    if (file.mimetype && file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Solo se permiten archivos de imagen'));
    }
  }
});

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Middleware de autenticación para administrador
function verificarAdmin(req, res, next) {
  const pass = req.headers['x-admin-pass'];
  if (!pass || pass !== ADMIN_PASS) {
    return res.status(401).json({ error: 'No autorizado' });
  }
  next();
}

// Normalizar precio por paquete (opcional: vacío -> null)
function normalizarPrecioPaquete(valor) {
  if (valor === undefined || valor === null || String(valor).trim() === '') {
    return { valor: null, error: null };
  }
  const num = Number(valor);
  if (Number.isNaN(num) || num < 0) {
    return {
      valor: null,
      error: 'El precio por paquete debe ser un número válido mayor o igual a 0.'
    };
  }
  return { valor: num, error: null };
}

// Validar campos del producto
function validarProducto(nombre, categoria, precio, precioPaqueteRaw) {
  const precioNum = Number(precio);
  if (!nombre || !nombre.trim()) {
    return { error: 'El nombre del producto es obligatorio.' };
  }
  if (!categoria || !categoria.trim()) {
    return { error: 'La categoría es obligatoria.' };
  }
  if (Number.isNaN(precioNum) || precioNum < 0) {
    return { error: 'El precio debe ser un número válido mayor o igual a 0.' };
  }

  const paquete = normalizarPrecioPaquete(precioPaqueteRaw);
  if (paquete.error) {
    return { error: paquete.error };
  }

  return { error: null, precioPaquete: paquete.valor };
}

// Endpoint de salud para Render
app.get('/api/health', (req, res) => {
  res.json({ ok: true, status: 'activo' });
});

// Login Admin
app.post('/api/admin/login', (req, res) => {
  const { password } = req.body || {};
  if (password === ADMIN_PASS) {
    return res.json({ ok: true });
  }
  return res.status(401).json({ error: 'Contraseña incorrecta' });
});

// Listar productos
app.get('/api/productos', async (req, res) => {
  try {
    const productos = await Producto.obtenerTodos();
    res.json(productos);
  } catch (err) {
    console.error('Error GET /api/productos:', err.message);
    res.status(500).json({ error: 'Error al cargar productos' });
  }
});

// Crear producto
app.post('/api/productos', verificarAdmin, upload.single('imagenFile'), async (req, res) => {
  try {
    const { nombre, categoria, precio, precioPaquete, imagenUrl } = req.body;
    const validacion = validarProducto(nombre, categoria, precio, precioPaquete);
    if (validacion.error) {
      return res.status(400).json({ error: validacion.error });
    }

    let imagenFinal = (imagenUrl || '').trim();
    if (req.file) {
      imagenFinal = await Producto.subirImagen(req.file);
    }

    const creado = await Producto.crear({
      nombre: nombre.trim(),
      categoria: categoria.trim(),
      precio: Number(precio),
      precio_paquete: validacion.precioPaquete,
      imagen: imagenFinal
    });

    res.status(201).json(creado);
  } catch (err) {
    console.error('Error POST /api/productos:', err.message);
    res.status(500).json({ error: err.message || 'Error al crear producto' });
  }
});

// Actualizar producto (precio, precio por paquete, nombre, categoría o imagen)
app.put('/api/productos/:id', verificarAdmin, upload.single('imagenFile'), async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'ID inválido' });
    }

    const actual = await Producto.obtenerPorId(id);
    if (!actual) {
      return res.status(404).json({ error: 'Producto no encontrado' });
    }

    const { nombre, categoria, precio, precioPaquete, imagenUrl } = req.body;
    const validacion = validarProducto(nombre, categoria, precio, precioPaquete);
    if (validacion.error) {
      return res.status(400).json({ error: validacion.error });
    }

    let imagenFinal = actual.imagen || '';

    if (req.file) {
      imagenFinal = await Producto.subirImagen(req.file);
      await Producto.eliminarImagenSiEsDeSupabase(actual.imagen);
    } else if (typeof imagenUrl === 'string' && imagenUrl.trim() !== '') {
      if (actual.imagen !== imagenUrl.trim()) {
        await Producto.eliminarImagenSiEsDeSupabase(actual.imagen);
      }
      imagenFinal = imagenUrl.trim();
    }

    const actualizado = await Producto.actualizar(id, {
      nombre: nombre.trim(),
      categoria: categoria.trim(),
      precio: Number(precio),
      precio_paquete: validacion.precioPaquete,
      imagen: imagenFinal
    });

    res.json(actualizado);
  } catch (err) {
    console.error('Error PUT /api/productos/:id:', err.message);
    res.status(500).json({ error: err.message || 'Error al actualizar producto' });
  }
});

// Eliminar producto
app.delete('/api/productos/:id', verificarAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'ID inválido' });
    }

    const eliminado = await Producto.eliminar(id);
    if (!eliminado) {
      return res.status(404).json({ error: 'Producto no encontrado' });
    }

    res.json({ ok: true });
  } catch (err) {
    console.error('Error DELETE /api/productos/:id:', err.message);
    res.status(500).json({ error: 'Error al eliminar producto' });
  }
});

// Manejo de errores de Multer o JSON
app.use((err, req, res, next) => {
  if (err) {
    return res.status(400).json({ error: err.message || 'Solicitud inválida' });
  }
  next();
});

app.listen(PORT, () => {
  console.log(`Servidor corriendo en http://localhost:${PORT}`);
});