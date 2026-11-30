let productos = [];
let adminPassword = '';
let categoriaActiva = 'Todas';
const STORAGE_BUSQUEDAS = 'tienda_flor_top_buscados_v1';
const STORAGE_PRODUCTOS_CACHE = 'tienda_flor_productos_cache_v1';

const gridProductos = document.getElementById('gridProductos');
const buscador = document.getElementById('buscador');
const contadorResultados = document.getElementById('contadorResultados');
const btnAdmin = document.getElementById('btnAdmin');
const seccionTop10 = document.getElementById('seccionTop10');
const listaTop10 = document.getElementById('listaTop10');

const modalLogin = document.getElementById('modalLogin');
const modalProducto = document.getElementById('modalProducto');
const formProducto = document.getElementById('formProducto');
const btnGuardarProd = document.getElementById('btnGuardarProd');

function normalizar(texto) {
  return (texto || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function sincronizarCategoriasVisuales() {
  const actualNorm = normalizar(categoriaActiva);
  document.querySelectorAll('.btn-visual-cat').forEach((btn) => {
    const btnNorm = normalizar(btn.getAttribute('data-categoria'));
    btn.classList.toggle('activo', btnNorm === actualNorm);
  });
}

function obtenerConteoBusquedas() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_BUSQUEDAS)) || {};
  } catch {
    return {};
  }
}

function guardarConteoBusquedas(conteo) {
  try {
    localStorage.setItem(STORAGE_BUSQUEDAS, JSON.stringify(conteo));
  } catch {
    // Ignorar errores de almacenamiento si el navegador está restringido
  }
}

function registrarBusquedaProducto(productoId) {
  const conteo = obtenerConteoBusquedas();
  conteo[productoId] = (conteo[productoId] || 0) + 1;
  guardarConteoBusquedas(conteo);
  renderizarTop10();
}

function renderizarTop10() {
  if (!productos.length) {
    seccionTop10.classList.add('oculto');
    return;
  }

  const conteo = obtenerConteoBusquedas();
  const tieneHistorial = Object.values(conteo).some((v) => v > 0);

  const ordenados = [...productos].sort((a, b) => {
    const diff = (conteo[b.id] || 0) - (conteo[a.id] || 0);
    if (diff !== 0) return diff;
    return Number(a.id) - Number(b.id);
  });

  const top10 = ordenados.slice(0, 10);
  if (!top10.length) {
    seccionTop10.classList.add('oculto');
    return;
  }

  seccionTop10.classList.remove('oculto');
  const subtitulo = seccionTop10.querySelector('.top10-header span');
  if (subtitulo) {
    subtitulo.textContent = tieneHistorial
      ? 'Según búsquedas recientes'
      : 'Destacados del catálogo';
  }

  listaTop10.innerHTML = '';
  top10.forEach((prod, idx) => {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'top10-chip';
    chip.innerHTML = `
      <span class="top10-rank">#${idx + 1}</span>
      <span>${prod.nombre}</span>
      <span class="top10-precio">Bs. ${Number(prod.precio).toFixed(2)}</span>
    `;
    chip.addEventListener('click', () => {
      registrarBusquedaProducto(prod.id);
      buscador.value = prod.nombre;
      categoriaActiva = 'Todas';
      sincronizarCategoriasVisuales();
      renderizarProductos(false);
    });
    listaTop10.appendChild(chip);
  });
}

async function cargarProductos() {
  try {
    const res = await fetch('/api/productos');
    if (!res.ok) throw new Error('Error al consultar');
    productos = await res.json();

    try {
      localStorage.setItem(STORAGE_PRODUCTOS_CACHE, JSON.stringify(productos));
    } catch {
      // Ignorar si el almacenamiento local está lleno o restringido
    }

    sincronizarCategoriasVisuales();
    renderizarTop10();
    renderizarProductos(false);
  } catch (err) {
    try {
      const respaldo = localStorage.getItem(STORAGE_PRODUCTOS_CACHE);
      if (respaldo) {
        productos = JSON.parse(respaldo);
        sincronizarCategoriasVisuales();
        renderizarTop10();
        renderizarProductos(false);
        contadorResultados.textContent += ' (copia guardada sin conexión)';
        return;
      }
    } catch {
      // Ignorar error de lectura de respaldo
    }
    contadorResultados.textContent = 'No se pudieron cargar los productos.';
  }
}

function renderizarProductos(esBusquedaManual = false) {
  const textoLimpio = buscador.value.trim();
  const texto = normalizar(textoLimpio);
  const catNorm = normalizar(categoriaActiva);

  const filtrados = productos.filter((p) => {
    const coincideTexto = !texto || normalizar(p.nombre).includes(texto);
    const coincideCat = catNorm === 'todas' || normalizar(p.categoria) === catNorm;
    return coincideTexto && coincideCat;
  });

  if (esBusquedaManual && texto.length >= 2 && filtrados.length > 0 && filtrados.length <= 5) {
    filtrados.forEach((p) => {
      const conteo = obtenerConteoBusquedas();
      conteo[p.id] = (conteo[p.id] || 0) + 1;
      guardarConteoBusquedas(conteo);
    });
    renderizarTop10();
  }

  contadorResultados.textContent = `Mostrando ${filtrados.length} producto(s)`;
  gridProductos.innerHTML = '';

  const barraExistente = document.getElementById('barraAdmin');
  if (barraExistente) barraExistente.remove();

  if (adminPassword) {
    const barra = document.createElement('div');
    barra.id = 'barraAdmin';
    barra.className = 'barra-admin-activa';
    barra.innerHTML = `
      <span><strong>Modo Admin</strong></span>
      <button type="button" class="btn-primario" onclick="abrirModalNuevo()">+ Agregar</button>
    `;
    gridProductos.parentNode.insertBefore(barra, gridProductos);
  }

  filtrados.forEach((prod) => {
    const card = document.createElement('article');
    card.className = 'card';

    const imgHtml = prod.imagen
      ? `<img src="${prod.imagen}" alt="${prod.nombre}" loading="lazy" />`
      : `<div class="sin-foto">Sin imagen</div>`;

    const tienePaquete =
      prod.precio_paquete !== null &&
      prod.precio_paquete !== undefined &&
      String(prod.precio_paquete).trim() !== '' &&
      Number(prod.precio_paquete) > 0;

    const paqueteHtml = tienePaquete
      ? `<div class="card-precio-paquete">Paquete: Bs. ${Number(prod.precio_paquete).toFixed(2)}</div>`
      : '';

    const adminBotones = adminPassword
      ? `
        <div class="card-admin-btns">
          <button type="button" class="btn-editar" onclick="abrirModalEditar(${prod.id})">Editar</button>
          <button type="button" class="btn-borrar" onclick="eliminarProducto(${prod.id})">Borrar</button>
        </div>`
      : '';

    card.innerHTML = `
      <div>
        <div class="card-img-box">${imgHtml}</div>
        <div class="card-body">
          <span class="badge-cat">${prod.categoria}</span>
          <h3 class="card-titulo">${prod.nombre}</h3>
          <div class="card-precios">
            <div class="card-precio">Bs. ${Number(prod.precio).toFixed(2)}</div>
            ${paqueteHtml}
          </div>
        </div>
      </div>
      ${adminBotones}
    `;

    gridProductos.appendChild(card);
  });
}

buscador.addEventListener('input', () => {
  // Al usar el buscador, buscar en todas las categorías para no bloquear resultados
  if (normalizar(categoriaActiva) !== 'todas') {
    categoriaActiva = 'Todas';
    sincronizarCategoriasVisuales();
  }
  renderizarProductos(true);
});

buscador.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    renderizarProductos(true);
    buscador.blur(); // Cierra el teclado en el celular
  }
});

document.querySelectorAll('.btn-visual-cat').forEach((btn) => {
  btn.addEventListener('click', () => {
    const categoriaSeleccionada = btn.getAttribute('data-categoria') || 'Todas';
    const catNorm = normalizar(categoriaSeleccionada);

    if (catNorm === 'todas' || normalizar(categoriaActiva) === catNorm) {
      categoriaActiva = 'Todas';
    } else {
      categoriaActiva = categoriaSeleccionada;
      buscador.value = '';
    }

    sincronizarCategoriasVisuales();
    renderizarProductos(false);
    contadorResultados.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  });
});

btnAdmin.addEventListener('click', () => {
  if (adminPassword) {
    adminPassword = '';
    btnAdmin.textContent = 'Admin';
    renderizarProductos(false);
  } else {
    document.getElementById('inputPassword').value = '';
    document.getElementById('errorLogin').classList.add('oculto');
    modalLogin.classList.remove('oculto');
  }
});

document.getElementById('btnCancelarLogin').addEventListener('click', () => {
  modalLogin.classList.add('oculto');
});

document.getElementById('btnConfirmarLogin').addEventListener('click', async () => {
  const pass = document.getElementById('inputPassword').value;
  const res = await fetch('/api/admin/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password: pass })
  });

  if (res.ok) {
    adminPassword = pass;
    btnAdmin.textContent = 'Salir';
    modalLogin.classList.add('oculto');
    renderizarProductos(false);
  } else {
    const err = document.getElementById('errorLogin');
    err.textContent = 'Contraseña incorrecta';
    err.classList.remove('oculto');
  }
});

window.abrirModalNuevo = function () {
  document.getElementById('tituloModalProducto').textContent = 'Nuevo Producto';
  formProducto.reset();
  document.getElementById('prodId').value = '';
  document.getElementById('prodPrecioPaquete').value = '';
  modalProducto.classList.remove('oculto');
};

window.abrirModalEditar = function (id) {
  const prod = productos.find((p) => p.id === id);
  if (!prod) return;

  document.getElementById('tituloModalProducto').textContent = 'Editar Producto';
  document.getElementById('prodId').value = prod.id;
  document.getElementById('prodNombre').value = prod.nombre;
  document.getElementById('prodCategoria').value = prod.categoria;
  document.getElementById('prodPrecio').value = prod.precio;
  document.getElementById('prodPrecioPaquete').value =
    prod.precio_paquete !== null && prod.precio_paquete !== undefined
      ? prod.precio_paquete
      : '';
  document.getElementById('prodImagenFile').value = '';
  document.getElementById('prodImagenUrl').value = prod.imagen || '';
  modalProducto.classList.remove('oculto');
};

document.getElementById('btnCancelarProd').addEventListener('click', () => {
  modalProducto.classList.add('oculto');
});

formProducto.addEventListener('submit', async (e) => {
  e.preventDefault();
  btnGuardarProd.disabled = true;
  btnGuardarProd.textContent = 'Guardando...';

  try {
    const id = document.getElementById('prodId').value;
    const formData = new FormData();
    formData.append('nombre', document.getElementById('prodNombre').value);
    formData.append('categoria', document.getElementById('prodCategoria').value);
    formData.append('precio', document.getElementById('prodPrecio').value);
    formData.append('precioPaquete', document.getElementById('prodPrecioPaquete').value);

    const archivo = document.getElementById('prodImagenFile').files[0];
    const url = document.getElementById('prodImagenUrl').value.trim();

    if (archivo) {
      formData.append('imagenFile', archivo);
    } else {
      formData.append('imagenUrl', url);
    }

    const endpoint = id ? `/api/productos/${id}` : '/api/productos';
    const method = id ? 'PUT' : 'POST';

    const res = await fetch(endpoint, {
      method,
      headers: { 'x-admin-pass': adminPassword },
      body: formData
    });

    const data = await res.json();
    if (!res.ok) {
      alert(data.error || 'No se pudo guardar el producto.');
      return;
    }

    modalProducto.classList.add('oculto');
    await cargarProductos();
  } catch (err) {
    alert('Error de conexión al guardar.');
  } finally {
    btnGuardarProd.disabled = false;
    btnGuardarProd.textContent = 'Guardar';
  }
});

window.eliminarProducto = async function (id) {
  if (!confirm('¿Eliminar este producto?')) return;

  const res = await fetch(`/api/productos/${id}`, {
    method: 'DELETE',
    headers: { 'x-admin-pass': adminPassword }
  });

  if (res.ok) {
    await cargarProductos();
  } else {
    alert('No se pudo eliminar el producto.');
  }
};

cargarProductos();