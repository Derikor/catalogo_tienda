const path = require('path');
const { supabase, bucketName } = require('../config/supabase');

class Producto {
  static async obtenerTodos() {
    const { data, error } = await supabase
      .from('productos')
      .select('*')
      .order('id', { ascending: false });

    if (error) throw error;
    return data || [];
  }

  static async obtenerPorId(id) {
    const { data, error } = await supabase
      .from('productos')
      .select('*')
      .eq('id', id)
      .single();

    if (error) return null;
    return data;
  }

  static async subirImagen(file) {
    const ext = (path.extname(file.originalname) || '.jpg').toLowerCase();
    const nombreArchivo = `prod_${Date.now()}_${Math.round(Math.random() * 1e6)}${ext}`;

    const { error } = await supabase.storage
      .from(bucketName)
      .upload(nombreArchivo, file.buffer, {
        contentType: file.mimetype,
        upsert: false
      });

    if (error) throw error;

    const { data: publicData } = supabase.storage
      .from(bucketName)
      .getPublicUrl(nombreArchivo);

    return publicData.publicUrl;
  }

  static async eliminarImagenSiEsDeSupabase(urlImagen) {
    if (!urlImagen || !urlImagen.includes(`/storage/v1/object/public/${bucketName}/`)) {
      return;
    }
    const partes = urlImagen.split(`/storage/v1/object/public/${bucketName}/`);
    const nombreArchivo = partes[1];
    if (!nombreArchivo) return;

    await supabase.storage.from(bucketName).remove([nombreArchivo]);
  }

  static async crear({ nombre, categoria, precio, precio_paquete, imagen }) {
    const { data, error } = await supabase
      .from('productos')
      .insert([{
        nombre,
        categoria,
        precio,
        precio_paquete: precio_paquete ?? null,
        imagen: imagen || ''
      }])
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  static async actualizar(id, { nombre, categoria, precio, precio_paquete, imagen }) {
    const { data, error } = await supabase
      .from('productos')
      .update({
        nombre,
        categoria,
        precio,
        precio_paquete: precio_paquete ?? null,
        imagen: imagen || ''
      })
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  static async eliminar(id) {
    const actual = await Producto.obtenerPorId(id);
    if (!actual) return false;

    const { error } = await supabase
      .from('productos')
      .delete()
      .eq('id', id);

    if (error) throw error;

    await Producto.eliminarImagenSiEsDeSupabase(actual.imagen);
    return true;
  }
}

module.exports = Producto;