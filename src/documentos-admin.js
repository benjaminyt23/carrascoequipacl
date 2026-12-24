import { escapar as e } from './sitio-datos.js';
import { validarDocumento, validarEmisor, emisorPredeterminado, solicitarNumeroDocumento, mensajeErrorDocumentos, dineroDocumento as dinero } from './documentos-datos.js';
import { generarPDFDocumento } from './documentos-pdf.js';

const fechaHoy=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;};
const campo=(nombre,titulo,tipo='text')=>`<label>${titulo}<input name="${nombre}" type="${tipo}" ${['cliente','fecha'].includes(nombre)?'required':''}></label>`;

export function crearDocumentosAdmin({raiz,cliente,esAdmin,obtenerProductos,obtenerConfiguracion}) {
  // Estos datos existen solo en memoria: no se envían ni guardan en Supabase.
  let numero=null,items=[],sucio=false,ocupado=false,revision=0;
  raiz.innerHTML=`<section class="panel documentos-panel"><span class="eyebrow">GESTIÓN / DOCUMENTOS</span><h2>Cotizaciones y guías en PDF</h2><p>Completa el documento y descarga su PDF. Supabase guarda únicamente el contador de numeración; no se guarda un historial de clientes ni de documentos.</p><div class="acciones"><button type="button" class="secundario" data-doc="nuevo">Nuevo documento</button></div><p class="ayuda" id="doc-estado" role="status"></p><form id="doc-form"><details class="doc-emisor"><summary>Datos del negocio que aparecerán en el PDF</summary><div class="form-grid">${campo('emisor_nombre','Nombre / razón social del emisor')}${campo('emisor_rut','RUT del emisor (opcional)')}${campo('emisor_giro','Giro del negocio (opcional)')}${campo('emisor_direccion','Dirección del negocio')}${campo('emisor_correo','Correo del negocio','email')}${campo('emisor_telefono','Teléfono del negocio')}${campo('emisor_logo','Logo: URL HTTPS de imagen','url')}</div><p class="ayuda">Emisor: Maribel Andrea Chavarria Cabrera. Los ajustes de estos campos se usan solamente en este PDF.</p><button type="button" class="secundario" data-doc="usar-emisor">Usar datos predeterminados de Maribel</button></details><div class="form-grid"><label>Tipo<select name="tipo"><option value="cotizacion">Cotización</option><option value="guia">Guía de despacho interna</option></select></label>${campo('fecha','Fecha','date')}${campo('cliente','Nombre o razón social del cliente')}${campo('rut','RUT del cliente (opcional)')}${campo('giro','Giro del cliente (opcional)')}${campo('correo','Correo del cliente','email')}${campo('telefono','Teléfono del cliente')}${campo('direccion','Dirección / destino')}${campo('comuna','Comuna')}${campo('ciudad','Ciudad')}${campo('referencia','Referencia del cliente (opcional)')}${campo('transporte','Transporte / responsable (opcional)')}</div><h3>Ítems del documento</h3><p class="ayuda">Los productos se leen del catálogo. Cambiar precios aquí no modifica productos ni descuenta stock.</p><div class="doc-agregar"><label>Producto del catálogo<select id="doc-producto"><option value="">Selecciona un producto</option></select></label><button class="secundario" type="button" data-doc="producto">Agregar producto</button><button class="secundario" type="button" data-doc="manual">Agregar servicio / ítem manual</button></div><div id="doc-items"></div><label id="doc-iva"><input type="checkbox" name="agregar_iva"> Agregar IVA 19% a los precios ingresados (solo si son valores netos)</label><p id="doc-total" class="doc-total" aria-live="polite"></p><label>Observaciones / condiciones / vigencia<textarea name="observaciones" rows="4" maxlength="2500"></textarea></label><div class="acciones doc-acciones"><button class="primario" type="submit">Generar y descargar PDF</button></div><p class="ayuda">El PDF se descarga a tu dispositivo. Al cerrar o actualizar esta página se pierde el formulario. Una descarga repetida sin cambios conserva su número; modificar el documento genera un número nuevo en la siguiente descarga.</p></form></section>`;
  const $=s=>raiz.querySelector(s),form=$('#doc-form');
  const estado=(t,error=false)=>{$('#doc-estado').textContent=t;$('#doc-estado').className=error?'error':'ayuda';};
  function llenarEmisor(){const d=emisorPredeterminado(obtenerConfiguracion()||{});for(const k of ['nombre','rut','giro','direccion','correo','telefono','logo'])form.elements['emisor_'+k].value=d[k]||'';}
  function datos(){const v=Object.fromEntries(new FormData(form));const emisor=validarEmisor(Object.fromEntries(['nombre','rut','giro','direccion','correo','telefono','logo'].map(k=>[k,v['emisor_'+k]])));return validarDocumento({...v,agregar_iva:form.elements.agregar_iva.checked,items,emisor});}
  function totales(){
    const guia=form.elements.tipo.value==='guia';$('#doc-iva').hidden=guia;
    raiz.querySelectorAll('[data-precio]').forEach(n=>n.hidden=guia);
    try{const d=datos();$('#doc-total').textContent=guia?`${d.items.reduce((a,i)=>a+i.cantidad,0)} unidades · Sin valores en el PDF`:`${d.agregar_iva?'Neto: '+dinero(d.subtotal)+' · IVA: '+dinero(d.iva)+' · ':''}Total: ${dinero(d.total)}`;}catch{$('#doc-total').textContent='Completa cliente e ítems para calcular el resumen.';}
  }
  function cambiar(){revision++;sucio=true;numero=null;totales();estado('Cambios locales. No se ha reservado un número para esta versión.');}
  function pintarItems(){
    $('#doc-items').innerHTML=items.map((i,n)=>`<div class="doc-item"><label>Código (opcional)<input data-item="${n}" data-campo="codigo" value="${e(i.codigo||'')}" maxlength="40"></label><label>Descripción<input data-item="${n}" data-campo="descripcion" value="${e(i.descripcion)}" maxlength="700" required></label><label>Cantidad<input type="number" min="1" max="100000" step="1" data-item="${n}" data-campo="cantidad" value="${e(i.cantidad)}" required></label><label data-precio>Precio unitario CLP<input type="number" min="0" max="1000000000" step="1" data-item="${n}" data-campo="precio" value="${e(i.precio)}" required></label><button type="button" class="eliminar" data-quitar-item="${n}">Quitar</button></div>`).join('');totales();
  }
  function reset(){revision++;form.reset();llenarEmisor();form.elements.fecha.value=fechaHoy();numero=null;items=[];sucio=false;pintarItems();estado('El siguiente número se asignará al descargar. El documento no se guarda en la base de datos.');}
  form.addEventListener('input',event=>{if(ocupado||event.target.id==='doc-producto')return;const t=event.target;if(t.dataset.item!==undefined)items[Number(t.dataset.item)][t.dataset.campo]=t.value;cambiar();});
  form.addEventListener('change',event=>{if(ocupado||event.target.id==='doc-producto')return;cambiar();});
  form.addEventListener('submit',event=>{
    event.preventDefault();if(ocupado||!esAdmin()||!form.reportValidity())return;
    void descargar();
  });
  async function descargar(){
    ocupado=true;const actual=revision;
    const controles=[...raiz.querySelectorAll('button,input,textarea,select')];
    try{
      const d=datos();controles.forEach(n=>n.disabled=true);
      const pdf=await generarPDFDocumento(d,async()=>{
        if(!esAdmin()||revision!==actual)throw new Error('Operación cancelada.');
        if(numero===null){
          const reservado=await solicitarNumeroDocumento(cliente);
          if(!esAdmin()||revision!==actual)throw new Error('Operación cancelada.');
          numero=reservado;
        }
        return numero;
      });
      if(!esAdmin()||revision!==actual)return;
      pdf.save(`${d.tipo}-${numero}.pdf`);sucio=false;
      estado(`Descarga iniciada · N° ${numero}. Comprueba tus archivos. No se guardó el documento en Supabase.`);
    }catch(error){if(esAdmin()&&revision===actual)estado(mensajeErrorDocumentos(error),true);}
    finally{ocupado=false;controles.forEach(n=>n.disabled=false);}
  }
  raiz.addEventListener('click',event=>{
    const b=event.target.closest('button');if(!b||ocupado||!esAdmin())return;
    if(b.dataset.doc==='nuevo'){if(!sucio||confirm('¿Descartar este formulario sin descargar? No hay una copia guardada.'))reset();}
    if(b.dataset.doc==='usar-emisor'){llenarEmisor();cambiar();}
    if(b.dataset.quitarItem!==undefined){items.splice(Number(b.dataset.quitarItem),1);cambiar();pintarItems();}
    if(b.dataset.doc==='manual'){if(items.length>=100)return estado('Máximo 100 ítems.',true);items.push({descripcion:'',cantidad:1,precio:0,producto_id:null});cambiar();pintarItems();}
    if(b.dataset.doc==='producto'){
      const p=obtenerProductos().find(p=>p.id===$('#doc-producto').value);
      if(!p)return estado('Selecciona un producto del catálogo.',true);
      if(items.length>=100)return estado('Máximo 100 ítems.',true);
      items.push({producto_id:p.id,descripcion:[p.nombre,p.vehiculo,p.ano].filter(Boolean).join(' · '),cantidad:1,precio:Number(p.precio)});cambiar();pintarItems();
    }
  });
  window.addEventListener('beforeunload',event=>{if((sucio||ocupado)&&esAdmin()){event.preventDefault();event.returnValue='';}});
  reset();
  return {
    async abrir(){if(!esAdmin())return;if(!sucio&&numero===null)llenarEmisor();$('#doc-producto').innerHTML='<option value="">Selecciona un producto</option>'+obtenerProductos().map(p=>`<option value="${e(p.id)}">${e(p.nombre)} · ${e(p.vehiculo)} · ${e(dinero(p.precio))}</option>`).join('');},
    cerrarSesion(){reset();$('#doc-producto').innerHTML='<option value="">Selecciona un producto</option>';},
  };
}
