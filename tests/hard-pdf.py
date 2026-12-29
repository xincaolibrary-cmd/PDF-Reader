# Makes a PDF that hides the same secret in many places, to test redaction.
import sys, io
from reportlab.pdfgen import canvas
from pypdf import PdfReader, PdfWriter
from pypdf.generic import NameObject as N, ArrayObject, DictionaryObject, TextStringObject, FloatObject, StreamObject
b = io.BytesIO(); c = canvas.Canvas(b, pagesize=(612, 792)); c.setTitle('About SECRETNAME')
c.setFont('Helvetica-Bold', 20); c.drawString(72, 700, '1 Introduction'); c.setFont('Helvetica', 12); c.drawString(72, 660, 'Paid to SECRETNAME on Monday.'); c.drawString(72, 600, 'Visible line stays.')
c.acroForm.textfield(name='who', value='SECRETFORM', x=72, y=640, width=200, height=16); c.bookmarkPage('a'); c.addOutlineEntry('Payment to SECRETNAME', 'a'); c.showPage()
c.setFont('Helvetica-Bold', 20); c.drawString(72, 700, '2 Second part'); c.setFont('Helvetica', 12); c.drawString(72, 660, 'Page two text.'); c.linkAbsolute('go', 'a', (72, 650, 200, 670)); c.bookmarkPage('b'); c.addOutlineEntry('Second', 'b'); c.showPage(); c.save()
w = PdfWriter(clone_from=PdfReader(b)); w.add_attachment('source.txt', b'SECRETNAME in an attachment')
x = StreamObject(); x._data = b'<x>SECRETNAME xmp</x>'; x[N('/Type')] = N('/Metadata'); x[N('/Subtype')] = N('/XML'); w._root_object[N('/Metadata')] = w._add_object(x)
f = StreamObject(); f._data = b'BT /F1 9 Tf 72 500 Td (SECRETSHARED) Tj ET'; f.update({N('/Type'): N('/XObject'), N('/Subtype'): N('/Form'), N('/BBox'): ArrayObject(map(FloatObject, (0, 0, 612, 792)))}); fr = w._add_object(f)
res = w.pages[0]['/Resources'].get_object(); res[N('/XObject')] = DictionaryObject({N('/Shared'): fr}); shared = w._add_object(res)
for p in w.pages: p[N('/Resources')] = shared
s = StreamObject(); s._data = w.pages[0].get_contents().get_data() + b'\nq /Shared Do Q'; w.pages[0][N('/Contents')] = w._add_object(s)
w.pages[0][N('/PieceInfo')] = DictionaryObject({N('/App'): TextStringObject('SECRETNAME piece')})
for p in w.pages: # an offset, sideways page
    p[N('/MediaBox')] = ArrayObject(map(FloatObject, (-20, -30, 612, 792))); p[N('/CropBox')] = ArrayObject(map(FloatObject, (30, 40, 600, 780))); p[N('/Rotate')] = FloatObject(90)
w.write(sys.argv[1])
