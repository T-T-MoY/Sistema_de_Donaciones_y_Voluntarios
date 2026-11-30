import type { Fila, Seccion } from '../components/reportes/filtros';

export type DatosPdf = {
  titulo: string;
  desde: string;
  hasta: string;
  /** Filtros aplicados, ya en texto legible */
  filtros: string[];
  secciones: Seccion[];
  archivo: string;
};

export async function exportarReportePdf({ titulo, desde, hasta, filtros, secciones, archivo }: DatosPdf) {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const margen = 13;
  const anchoPagina = doc.internal.pageSize.getWidth();
  const altoPagina = doc.internal.pageSize.getHeight();
  const anchoUtil = anchoPagina - margen * 2;
  const subtitulo = 'SISTEMA DE DONACIONES Y VOLUNTARIADO';
  const fechaEmision = new Date().toLocaleDateString('es-BO', { year: 'numeric', month: 'long', day: 'numeric' });
  const azul: [number, number, number] = [24, 48, 78];
  const turquesa: [number, number, number] = [22, 150, 145];
  const gris: [number, number, number] = [91, 105, 120];
  const grisClaro: [number, number, number] = [239, 244, 247];
  const altoFilaMin = 8;
  let y = 0;

  const encabezadoPagina = (continuacion = false) => {
    doc.setFillColor(...azul);
    doc.rect(0, 0, anchoPagina, 31, 'F');
    doc.setFillColor(...turquesa);
    doc.rect(0, 31, anchoPagina, 2, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.text(subtitulo, margen, 10);
    doc.setFontSize(17);
    doc.text(continuacion ? `${titulo} — continuación` : titulo, margen, 20);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(220, 232, 239);
    doc.text('INFORME DE CONSULTA', anchoPagina - margen, 11, { align: 'right' });
    y = 41;
  };

  const piePagina = () => {
    const paginas = doc.getNumberOfPages();
    for (let pagina = 1; pagina <= paginas; pagina++) {
      doc.setPage(pagina);
      doc.setDrawColor(218, 226, 232);
      doc.line(margen, altoPagina - 10, anchoPagina - margen, altoPagina - 10);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      doc.setTextColor(...gris);
      doc.text('Sistema de Donaciones y Voluntariado · Reporte generado automáticamente', margen, altoPagina - 5);
      doc.text(`Página ${pagina} de ${paginas}`, anchoPagina - margen, altoPagina - 5, { align: 'right' });
    }
  };

  encabezadoPagina();
  // Resumen del reporte en tarjetas
  const tarjetaY = y;
  const tarjetaH = 17;
  const gap = 4;
  const tarjetaW = (anchoUtil - gap * 2) / 3;
  const tarjetas = [
    { etiqueta: 'PERÍODO CONSULTADO', valor: `${desde}  —  ${hasta}` },
    { etiqueta: 'CONSULTAS INCLUIDAS', valor: String(secciones.length) },
    { etiqueta: 'FECHA DE EMISIÓN', valor: fechaEmision },
  ];
  tarjetas.forEach((t, i) => {
    const x = margen + i * (tarjetaW + gap);
    doc.setFillColor(...grisClaro);
    doc.roundedRect(x, tarjetaY, tarjetaW, tarjetaH, 2, 2, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(...turquesa);
    doc.text(t.etiqueta, x + 3, tarjetaY + 5);
    doc.setFontSize(9);
    doc.setTextColor(...azul);
    doc.text(doc.splitTextToSize(t.valor, tarjetaW - 6).slice(0, 1), x + 3, tarjetaY + 12);
  });
  y += tarjetaH + 9;

  const nota = (texto: string) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...gris);
    const lineas: string[] = doc.splitTextToSize(texto, anchoUtil);
    doc.text(lineas, margen, y);
    y += lineas.length * 3.5 + 3;
  };
  nota(`Filtros: ${filtros.length ? filtros.join('   ·   ') : 'ninguno (todos los registros del período)'}`);

  const dibujarTabla = (filas: Fila[]) => {
    const columnas = Object.keys(filas[0]);
    const anchoColumna = anchoUtil / columnas.length;
    const encabezadoTabla = () => {
      doc.setFillColor(...azul);
      doc.roundedRect(margen, y, anchoUtil, 9, 1.5, 1.5, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7);
      doc.setTextColor(255, 255, 255);
      columnas.forEach((col, i) => {
        const texto = doc.splitTextToSize(col.replace(/_/g, ' ').toUpperCase(), anchoColumna - 3).slice(0, 2);
        doc.text(texto, margen + i * anchoColumna + 1.5, y + 3.5);
      });
      y += 11;
    };
    encabezadoTabla();

    filas.forEach((fila, index) => {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      const celdas: string[][] = columnas.map((col) => doc.splitTextToSize(String(fila[col] ?? '—'), Math.max(10, anchoColumna - 4)));
      const lineas = Math.max(1, ...celdas.map((c) => c.length));
      const alto = Math.max(altoFilaMin, lineas * 3.3 + 4);
      if (y + alto > altoPagina - 16) {
        doc.addPage();
        encabezadoPagina(true);
        encabezadoTabla();
      }
      if (index % 2 === 0) {
        doc.setFillColor(246, 249, 251);
        doc.rect(margen, y - 2, anchoUtil, alto, 'F');
      }
      doc.setDrawColor(226, 233, 238);
      doc.line(margen, y + alto - 1, margen + anchoUtil, y + alto - 1);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      doc.setTextColor(55, 68, 82);
      celdas.forEach((lineasCelda, i) => {
        doc.text(lineasCelda, margen + i * anchoColumna + 1.5, y + 2.5);
      });
      y += alto;
    });
  };

  secciones.forEach((s) => {
    y += 3;
    // Evita dejar un título huérfano al final de la página
    if (y + 40 > altoPagina - 16) { doc.addPage(); encabezadoPagina(true); }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(...azul);
    doc.text(`${s.titulo} (${s.filas.length})`, margen, y + 3);
    y += 8;
    if (s.nota) nota(s.nota);
    if (s.filas.length) dibujarTabla(s.filas); else nota('Sin datos para los filtros seleccionados.');
  });

  piePagina();
  doc.save(archivo);
}
