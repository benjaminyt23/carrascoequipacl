import { escapar as e } from './sitio-datos.js';
import { validarDocumento, validarEmisor, emisorPredeterminado, referenciaDocumento, mensajeErrorDocumentos, dineroDocumento as dinero } from './documentos-datos.js';

const fechaHoy=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;};
const campo=(nombre,titulo,tipo='text')=>`<label>${titulo}<input name="${nombre}" type="${tipo}" ${['cliente','fecha'].includes(nombre)?'required':''}></label>`;

export function crearDocumentosAdmin({raiz,cliente,esAdmin,obtenerProductos,obtenerConfiguracion}) {
  let id=null,numero=null,items=[],historial=[],sucio=false,ocupado=false,perfilEmisor={};
  raiz.innerHTML=`<section class="panel documentos-panel"><span class="eyebrow">GESTIÓN / DOCUMENTOS</span><h2>Cotizaciones y guías internas</h2><p>Prepara un documento, guárdalo y descarga su PDF. Las guías son internas: no reemplazan un documento tributario del SII.</p><div class="acciones"><button type="button" class="secundario" data-doc="nuevo">Nuevo documento</button><button type="button" class="secundario" data-doc="historial">Actualizar historial</button></div><p class="ayuda" id="doc-estado" role="status"></p><form id="doc-form"><div class="form-grid"><label>Tipo<select name="tipo"><option value="cotizacion">Cotización</option><option value="guia">Guía de despacho interna</option></select></label>${campo('fecha','Fecha','date')}${campo('cliente','Nombre o razón social del cliente')}${campo('rut','RUT del cliente (opcional)')}${campo('correo','Correo del cliente','email')}${campo('telefono','Teléfono del cliente')}${campo('direccion','Dirección / destino')}${campo('referencia','Referencia del cliente (opcional)')}${campo('transporte','Transporte / responsable (opcional)')}</div><h3>Ítems del documento</h3><p class="ayuda">Al elegir un producto se copia su precio actual. Puedes editar el precio para esta cotización sin cambiar el catálogo. No se descuenta stock.</p><div class="doc-agregar"><label>Producto del catálogo<select id="doc-producto"><option value="">Selecciona un producto</option></select></label><button class="secundario" type="button" data-doc="producto">Agregar producto</button><button class="secundario" type="button" data-doc="manual">Agregar servicio / ítem manual</button></div><div id="doc-items"></div><label id="doc-iva"><input type="checkbox" name="agregar_iva"> Agregar IVA 19% a los precios ingresados (solo si son valores netos)</label><p id="doc-total" class="doc-total" aria-live="polite"></p><label>Observaciones / condiciones / vigencia<textarea name="observaciones" rows="4" maxlength="2500"></textarea></label><div class="acciones doc-acciones"><button class="primario" type="submit">Guardar documento</button><button class="secundario" type="button" data-doc="pdf">Descargar PDF</button></div><p class="ayuda">El emisor es independiente de la web. Supabase asigna un número interno al guardar: 0, 1, 2… Antes de guardar se descarga como borrador. No es numeración fiscal.</p></form><h3>Historial privado</h3><div id="doc-historial"></div></section>`;
  const $=s=>raiz.querySelector(s),form=$('#doc-form');
  const actualizarPDF=document.createElement('button');actualizarPDF.type='button';actualizarPDF.className='secundario';actualizarPDF.dataset.doc='actualizar-pdf';actualizarPDF.hidden=true;actualizarPDF.textContent='Guardar y actualizar el panel';
  form.querySelector('.doc-acciones').append(actualizarPDF);
  form.querySelector('.form-grid').insertAdjacentHTML('beforeend',`${campo('giro','Giro del cliente (opcional)')}${campo('comuna','Comuna')}${campo('ciudad','Ciudad')}`);
  form.insertAdjacentHTML('afterbegin',`<details class="doc-emisor"><summary>Datos del negocio que aparecerán en el PDF</summary><div class="form-grid">${campo('emisor_nombre','Nombre / razón social del emisor')}${campo('emisor_rut','RUT del emisor (opcional)')}${campo('emisor_giro','Giro del negocio (opcional)')}${campo('emisor_direccion','Dirección del negocio')}${campo('emisor_correo','Correo del negocio','email')}${campo('emisor_telefono','Teléfono del negocio')}${campo('emisor_logo','Logo: URL HTTPS de imagen','url')}</div><p class="ayuda">Emisor predeterminado: Maribel Andrea Chavarria Cabrera. Estos datos son independientes de la web y puedes ajustarlos para este documento. Si el logo no carga, se utiliza la marca textual.</p></details>`);
  form.querySelector('.doc-emisor').insertAdjacentHTML('beforeend','<div class="acciones"><button type="button" class="secundario" data-doc="usar-emisor">Usar datos predeterminados de Maribel</button><button type="button" class="secundario" data-doc="guardar-emisor">Guardar emisor para nuevos documentos</button></div>');
  function llenarEmisor(valor) {const datos=valor||emisorPredeterminado(obtenerConfiguracion()||{},perfilEmisor);for(const k of ['nombre','rut','giro','direccion','correo','telefono','logo'])form.elements['emisor_'+k].value=datos[k]||'';}
  function leerEmisor(){return validarEmisor(Object.fromEntries(['nombre','rut','giro','direccion','correo','telefono','logo'].map(k=>[k,form.elements['emisor_'+k].value])));}
  const estado=(t,error=false)=>{$('#doc-estado').textContent=t;$('#doc-estado').className=error?'error':'ayuda';};
  function datos() {
    const v=Object.fromEntries(new FormData(form));
    return validarDocumento({...v,agregar_iva:form.elements.agregar_iva.checked,items,emisor:leerEmisor()});
  }
  function totales() {
    const guia=form.elements.tipo.value==='guia';$('#doc-iva').hidden=guia;
    raiz.querySelectorAll('[data-precio]').forEach(n=>n.hidden=guia);
    try {const d=datos();$('#doc-total').textContent=guia?`${d.items.reduce((a,i)=>a+i.cantidad,0)} unidades · Sin valores en el PDF`:`${d.agregar_iva?'Neto: '+dinero(d.subtotal)+' · IVA: '+dinero(d.iva)+' · ':''}Total: ${dinero(d.total)}`;} catch {$('#doc-total').textContent='Completa cliente e ítems para calcular el resumen.';}
  }
  function pintarItems() {
    $('#doc-items').innerHTML=items.map((i,n)=>`<div class="doc-item"><label>Código (opcional)<input data-item="${n}" data-campo="codigo" value="${e(i.codigo||'')}" maxlength="40"></label><label>Descripción<input data-item="${n}" data-campo="descripcion" value="${e(i.descripcion)}" maxlength="700" required></label><label>Cantidad<input type="number" min="1" max="100000" step="1" data-item="${n}" data-campo="cantidad" value="${e(i.cantidad)}" required></label><label data-precio>Precio unitario CLP<input type="number" min="0" max="1000000000" step="1" data-item="${n}" data-campo="precio" value="${e(i.precio)}" required></label><button type="button" class="eliminar" data-quitar-item="${n}" aria-label="Quitar ítem ${n+1}">Quitar</button></div>`).join('');totales();
  }
  function reset() {form.reset();llenarEmisor();form.elements.fecha.value=fechaHoy();id=null;numero=null;items=[];sucio=false;actualizarPDF.hidden=true;pintarItems();estado('Nuevo documento. Supabase asignará su número al guardarlo.');}
  async function cargar() {
    const [documentos,perfil]=await Promise.all([
      cliente.from('documentos_internos').select('id,tipo,datos,numero,created_at,updated_at').order('updated_at',{ascending:false}).limit(100),
      cliente.from('configuracion_documentos').select('datos').eq('id',1).maybeSingle(),
    ]);
    if(!esAdmin()) return;
    if(documentos.error) throw documentos.error;if(perfil.error) throw perfil.error;
    perfilEmisor=perfil.data?.datos||{};if(!id&&!sucio)llenarEmisor();historial=documentos.data;
    $('#doc-historial').innerHTML=historial.map(d=>`<article class="cms-pagina-fila"><div><strong>${e(d.tipo==='guia'?'Guía interna':'Cotización')} · ${e(d.datos.cliente)}</strong><small>${e(d.datos.fecha)} · N° ${e(referenciaDocumento(d.numero))}</small></div><button class="secundario" type="button" data-abrir-doc="${e(d.id)}">Abrir</button></article>`).join('')||'<p class="ayuda">Todavía no has guardado documentos.</p>';
  }
  async function operar(fn) {
    if(ocupado||!esAdmin()) return;ocupado=true;
    raiz.querySelectorAll('button').forEach(b=>b.disabled=true);
    try {await fn();}catch(error){if(esAdmin()) estado(mensajeErrorDocumentos(error),true);}
    finally {ocupado=false;raiz.querySelectorAll('button').forEach(b=>b.disabled=false);}
  }
  form.addEventListener('input',event=>{
    sucio=true;const t=event.target;
    if(t.dataset.item!==undefined) items[Number(t.dataset.item)][t.dataset.campo]=t.value;
    totales();
  });
  form.addEventListener('change',()=>{sucio=true;totales();});
  async function guardarDocumento() {
    const d=datos(),nuevo=id||crypto.randomUUID(),fila={id:nuevo,tipo:d.tipo,datos:d,updated_at:new Date().toISOString()};
    const consulta=id?cliente.from('documentos_internos').update(fila).eq('id',id):cliente.from('documentos_internos').insert(fila);
    const {data,error}=await consulta.select('id,numero').single();
    if(error) throw error;if(!esAdmin()) return;
    id=data.id;numero=data.numero;sucio=false;estado(`Guardado · N° interno ${referenciaDocumento(numero)}`);await cargar();
  }
  form.addEventListener('submit',event=>{event.preventDefault();void operar(guardarDocumento);});
  raiz.addEventListener('click',event=>{
    const b=event.target.closest('button');if(!b||ocupado||!esAdmin()) return;
    if(b.dataset.doc==='actualizar-pdf'){
      void operar(async()=>{if(!form.reportValidity())return;if(!id||sucio)await guardarDocumento();if(esAdmin())window.location.reload();});return;
    }
    if(b.dataset.doc==='usar-emisor'){llenarEmisor();sucio=true;estado('Datos predeterminados aplicados. Guarda el documento para conservarlos.');return;}
    if(b.dataset.doc==='guardar-emisor'){
      void operar(async()=>{const emisor=leerEmisor();const {error}=await cliente.from('configuracion_documentos').upsert({id:1,datos:emisor});if(error)throw error;if(!esAdmin())return;perfilEmisor=emisor;estado('Emisor guardado para documentos nuevos. Los anteriores conservan su copia.');});return;
    }
    if(b.dataset.quitarItem!==undefined){items.splice(Number(b.dataset.quitarItem),1);sucio=true;pintarItems();return;}
    if(b.dataset.abrirDoc){
      if(sucio&&!confirm('Hay cambios sin guardar. ¿Descartarlos y abrir otro documento?')) return;
      const fila=historial.find(d=>d.id===b.dataset.abrirDoc);if(!fila) return;
      try {const d=validarDocumento(fila.datos);reset();id=fila.id;numero=fila.numero;llenarEmisor(d.emisor);items=d.items;Object.entries(d).forEach(([k,v])=>{if(form.elements[k]&&typeof v!=='object') {if(k==='agregar_iva') form.elements[k].checked=v;else form.elements[k].value=v;}});sucio=['nombre','giro','direccion'].some(k=>(fila.datos.emisor?.[k]||'')!==d.emisor[k]);pintarItems();estado(sucio?`Emisor corregido a Maribel. Guarda para actualizar el documento N° ${referenciaDocumento(numero)}.`:`Documento guardado · ${referenciaDocumento(numero)}`);}catch(error){estado(error.message,true);}return;
    }
    if(b.dataset.doc==='nuevo'){if(!sucio||confirm('¿Descartar los cambios sin guardar?')) reset();}
    if(b.dataset.doc==='historial') void operar(cargar);
    if(b.dataset.doc==='manual'){if(items.length>=100)return estado('Máximo 100 ítems.',true);items.push({descripcion:'',cantidad:1,precio:0,producto_id:null});sucio=true;pintarItems();}
    if(b.dataset.doc==='producto'){
      const p=obtenerProductos().find(p=>p.id===$('#doc-producto').value);
      if(!p)return estado('Selecciona un producto del catálogo.',true);
      if(items.length>=100)return estado('Máximo 100 ítems.',true);
      items.push({producto_id:p.id,descripcion:[p.nombre,p.vehiculo,p.ano].filter(Boolean).join(' · '),cantidad:1,precio:Number(p.precio)});sucio=true;pintarItems();
    }
    if(b.dataset.doc==='pdf') void operar(async()=>{
      if(!form.reportValidity())return;
      const d=datos(),ref=referenciaDocumento(numero,sucio);
      let modulo;
      try {modulo=await import('./documentos-pdf.js');}
      catch {
        if(!esAdmin())return;
        actualizarPDF.hidden=false;
        estado('No se pudo cargar el generador PDF. Puede haber una nueva versión o un problema de conexión. Usa “Guardar y actualizar el panel”; después vuelve a descargar el PDF. Tus cambios siguen en el formulario.',true);return;
      }
      if(!esAdmin())return;
      const {descargarPDFDocumento}=modulo;
      await descargarPDFDocumento(d,ref);estado('PDF generado. Revisa tus descargas.');
    });
  });
  window.addEventListener('beforeunload',event=>{if(sucio&&esAdmin()){event.preventDefault();event.returnValue='';}});
  reset();
  return {
    async abrir(){if(!esAdmin())return;if(!id&&!sucio)llenarEmisor();$('#doc-producto').innerHTML='<option value="">Selecciona un producto</option>'+obtenerProductos().map(p=>`<option value="${e(p.id)}">${e(p.nombre)} · ${e(p.vehiculo)} · ${e(dinero(p.precio))}</option>`).join('');await operar(cargar);},
    cerrarSesion(){perfilEmisor={};reset();historial=[];$('#doc-historial').textContent='';$('#doc-producto').innerHTML='<option value="">Selecciona un producto</option>';},
  };
}
