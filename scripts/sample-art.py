from math import cos, sin, pi
from pathlib import Path
from random import Random
from PIL import Image, ImageDraw, ImageFont
from reportlab.pdfgen import canvas
from reportlab.lib.colors import HexColor

ROOT = Path(__file__).resolve().parents[1]
FONTS = Path('C:/Windows/Fonts')
def font(name, size):
    fallback = '/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf' if name == 'georgia' else '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
    return ImageFont.truetype(str(FONTS / (name + '.ttf')) if FONTS.exists() else fallback, size)

covers = [
    ('foundations-of-faith', ('Foundations', 'of Faith'), '#193e35', '#e5c57b', 'arch'),
    ('journey-through-the-old-testament', ('Journey Through', 'the Old Testament'), '#874632', '#f4d1a0', 'mountains'),
    ('the-life-and-teaching-of-jesus', ('The Life and', 'Teaching of Jesus'), '#243b56', '#f2daa4', 'rays'),
    ('called-to-serve', ('Called', 'to Serve'), '#dfcfaa', '#4d492f', 'olive'),
    ('a-life-of-prayer', ('A Life of', 'Prayer'), '#533c55', '#e7c9a6', 'arch'),
    ('reading-scripture-well', ('Reading', 'Scripture Well'), '#e5d8b6', '#584833', 'rays'),
    ('growing-in-grace', ('Growing', 'in Grace'), '#40553e', '#e3cc9e', 'olive'),
    ('witness-and-mission', ('Witness and', 'Mission'), '#8a552c', '#f4d6a2', 'mountains'),
]
cover_dir = ROOT / 'public/images/covers'
cover_dir.mkdir(parents=True, exist_ok=True)
for index, (slug, title, base, ink, motif) in enumerate(covers):
    image = Image.new('RGB', (440, 628), base)
    pixels = image.load()
    rng = Random(index + 60)
    for y in range(628):
        for x in range(440):
            noise = rng.choice((-5, -2, -1, 0, 0, 1, 3, 5)) + round(4 * sin(x / 85))
            pixels[x, y] = tuple(max(0, min(255, v + noise)) for v in pixels[x, y])
    draw = ImageDraw.Draw(image)
    draw.line((11, 0, 11, 628), fill=ink, width=1)
    draw.rectangle((32, 26, 414, 602), outline=ink, width=2)
    draw.rectangle((39, 33, 407, 595), outline=ink, width=1)
    draw.text((222, 74), 'N E W   L I F E   B I B L E   S C H O O L', fill=ink, font=font('arial', 12), anchor='mm')
    for line, y in zip(title, [154,205]):
        size = 48 if len(line) <= 13 else 38
        draw.text((222, y), line, fill=ink, font=font('georgia', size), anchor='mm')
    center = (222, 398)
    if motif == 'arch':
        for radius in (80, 94, 107):
            draw.arc((222-radius, 375-radius, 222+radius, 375+radius),180,360,fill=ink,width=2)
            draw.line((222-radius,375,222-radius,502,222+radius,502,222+radius,375),fill=ink,width=2)
        draw.line((222,330,222,470),fill=ink,width=4)
        draw.line((179,373,265,373),fill=ink,width=4)
    if motif == 'mountains':
        draw.ellipse((115,288,330,503),outline=ink,width=2)
        for x,y in [(111,459),(122,470),(140,483),(161,493)]:
            draw.line((x,y,172,381,207,416,260,352,326,y),fill=ink,width=2)
        draw.ellipse((186,326,214,354),outline=ink,width=2)
    if motif == 'rays':
        for i in range(24):
            angle = i*pi/12
            draw.line((222+cos(angle)*65,398+sin(angle)*65,222+cos(angle)*111,398+sin(angle)*111),fill=ink,width=2)
        draw.ellipse((161,337,283,459),outline=ink,width=2)
        draw.line((222,362,222,434),fill=ink,width=4)
        draw.line((199,385,245,385),fill=ink,width=4)
    if motif == 'olive':
        for sign in [-1,1]:
            path = [(222+sign*int(92*sin(i*.026)), 502-i) for i in range(160)]
            draw.line(path,fill=ink,width=2)
            for step in range(24,156,19):
                x,y=path[step]
                draw.ellipse((min(x,x+sign*29),y-22,max(x,x+sign*29),y-2),outline=ink,width=2)
                draw.ellipse((min(x,x-sign*20),y-27,max(x,x-sign*20),y-4),outline=ink,width=2)
        draw.line((222,331,222,397),fill=ink,width=4)
        draw.line((200,354,244,354),fill=ink,width=4)
    draw.line((175,544,269,544),fill=ink,width=1)
    draw.text((222, 567), 'L E A R N I N G   R E S O U R C E S', fill=ink, font=font('arial', 12), anchor='mm')
    image.save(cover_dir / (slug + '.png'), optimize=True)

icons = ROOT / 'public/icons'
icons.mkdir(exist_ok=True)
for name, size in [('icon-192',192),('icon-512',512),('maskable',512),('apple',180)]:
    img = Image.new('RGB', (512,512), '#153d32')
    draw = ImageDraw.Draw(img)
    draw.rounded_rectangle((118,117,393,394), radius=50, outline='#c6a76b',width=4)
    draw.line((166,327,166,213,205,209,256,229,307,209,347,213,347,327,303,320,256,342,207,320,166,327),fill='#f1dfb7',width=8,joint='curve')
    draw.line((256,228,256,341),fill='#f1dfb7',width=8)
    img.resize((size,size),Image.Resampling.LANCZOS).save(icons / (name + '.png'))

directory = ROOT / 'fixtures'
directory.mkdir(exist_ok=True)
pdf = canvas.Canvas(str(directory / 'nlbs-sample.pdf'), pagesize=(595.28,841.89), pageCompression=1, invariant=1)
pdf.setTitle('Foundations of Faith: A Sample Study Guide')
pdf.setAuthor('New Life Bible School Library demo')
pages = [
    ('Foundations of Faith', 'An original library demonstration', [
        'This study guide demonstrates the New Life Bible School digital reader.',
        'Set aside time to read slowly and think about what you are learning.',
        'Use the next three pages to practice reflection, discussion, and service.',
    ]),
    ('Read with attention', 'Personal reflection', [
        'Read a short passage slowly, paying attention to its setting and audience.',
        'Write down a question you would like to discuss with your class.',
        'Choose a sentence that will help you remember the main idea.',
    ]),
    ('Learn in community', 'Group discussion', [
        'Ask each person to share one observation before you begin discussion.',
        'Listen closely and allow time for people who need a moment to respond.',
        'Compare your observations and identify themes worth studying further.',
    ]),
    ('Grow through service', 'Practical application', [
        'Identify one need in your school, church, or local community.',
        'Choose a small and practical way to serve someone this week.',
        'Reflect on what you learned and discuss a next step with your class.',
    ]),
]
for number, (title, subtitle, body) in enumerate(pages, 1):
    pdf.bookmarkPage('page-' + str(number))
    pdf.addOutlineEntry(title, 'page-' + str(number))
    pdf.setFillColor(HexColor('#faf8f3'))
    pdf.rect(0,0,596,842,fill=1,stroke=0)
    pdf.setFillColor(HexColor('#153d32'))
    pdf.rect(0,718,596,124,fill=1,stroke=0)
    pdf.setFillColor(HexColor('#ead3a5'))
    pdf.setFont('Helvetica-Bold',11)
    pdf.drawString(55,775,'NEW LIFE BIBLE SCHOOL  /  LIBRARY SAMPLE')
    pdf.setFillColor(HexColor('#153d32'))
    pdf.setFont('Times-Bold',34)
    pdf.drawString(55,650,title)
    pdf.setFont('Helvetica',14)
    pdf.drawString(55,614,subtitle)
    pdf.setStrokeColor(HexColor('#c6a76b'))
    pdf.line(55,588,540,588)
    pdf.setFillColor(HexColor('#1f2937'))
    pdf.setFont('Helvetica',12)
    for i,line in enumerate(body):
        pdf.drawString(55,541-i*34,line)
    pdf.setFont('Helvetica',11)
    pdf.drawString(55,46,'Original demonstration material')
    pdf.drawRightString(540,46,str(number))
    pdf.showPage()
pdf.save()
