"""Desenha as peças das festas da fase 3 (arte/festas/<nome>.png) pixel a pixel, em 1x, e salva a fonte .aseprite.

Cada peça é feita de primitivas (retângulos, elipses, pontos) nas cores da festa (festas.js) mais as fixas do
mundo_festa.js, com o contorno #231c2b por fora, como as peças do atlas. Depois, a CLI do Aseprite abre o PNG, grava o
.aseprite e exporta de novo o PNG (o arquivo que o montar_mundo.py lê).

Uso: python3 arte/festas/desenhar.py [nome ...]   (sem nomes, todas)
"""
import os
import subprocess
import sys

from PIL import Image

PASTA = os.path.dirname(os.path.abspath(__file__))
ASEPRITE = os.environ.get("ASEPRITE", "aseprite")
K = "#231c2b"   # o contorno das peças


def rgb(h):
    return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5)) + (255,)


class Tela:
    def __init__(self, w, h):
        self.w, self.h = w, h
        self.px = [[None] * w for _ in range(h)]

    def p(self, x, y, cor):
        if 0 <= x < self.w and 0 <= y < self.h and cor:
            self.px[y][x] = cor

    def ret(self, x0, y0, x1, y1, cor):   # inclusivo
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                self.p(x, y, cor)

    def elipse(self, cx, cy, rx, ry, cor):
        for y in range(int(cy - ry) - 1, int(cy + ry) + 2):
            for x in range(int(cx - rx) - 1, int(cx + rx) + 2):
                if ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1.0:
                    self.p(x, y, cor)

    def linhas(self, x0, y0, linhas, cores):   # um desenho em texto: cada letra uma cor de `cores`, "." vazio
        for j, l in enumerate(linhas):
            for i, ch in enumerate(l):
                if ch != ".":
                    self.p(x0 + i, y0 + j, cores[ch])

    def contorno(self, cor=K):   # o contorno por fora, nas 4 direções, só onde é vazio
        borda = [(x, y) for y in range(self.h) for x in range(self.w) if self.px[y][x] is None and any(
            0 <= x + dx < self.w and 0 <= y + dy < self.h and self.px[y + dy][x + dx] not in (None, cor)
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)))]
        for x, y in borda:
            self.px[y][x] = cor

    def imagem(self):
        im = Image.new("RGBA", (self.w, self.h), (0, 0, 0, 0))
        for y in range(self.h):
            for x in range(self.w):
                if self.px[y][x]:
                    im.putpixel((x, y), rgb(self.px[y][x]))
        return im


def flor(t, x, y, cor, sombra, miolo):   # uma rosa de 3x3 vista de cima, com o miolo e a sombra embaixo à direita
    t.p(x, y - 1, cor); t.p(x - 1, y, cor); t.p(x + 1, y, sombra); t.p(x, y + 1, sombra); t.p(x, y, miolo)


# Iemanjá (R-d): o balaio de palha cheio de flores brancas e azuis, com as fitas brancas e azuis caindo pelos lados.
# Sem figura da orixá.
def balaio_iemanja():
    t = Tela(22, 16)
    W, Ws, b, bs, n = "#f8fafc", "#cbd5e1", "#7dd3fc", "#38a3d6", "#1e3a8a"
    palha, palha2, palha3, verde, verde2, y = "#e0b066", "#b9853f", "#7a4a24", "#2f8f46", "#1d5e30", "#facc15"
    # o monte de flores, em cúpula sobre a borda: folhas por baixo e as rosas brancas e azuis por cima
    t.elipse(10.5, 7, 8.6, 5.6, verde2)
    t.elipse(10.5, 7, 7.6, 4.8, verde)
    flores = [(4, 7, W), (7, 6, b), (10, 6, W), (13, 6, b), (16, 7, W), (6, 4, W), (9, 3, b), (12, 3, W), (15, 4, W),
              (11, 5, W), (8, 5, W), (14, 5, b), (18, 8, b), (2, 8, W), (10, 1, W), (12, 1, b)]
    for x, yy, c in flores:
        flor(t, x, yy, c, Ws if c == W else bs, y if c == W else n)
    # o corpo do balaio: uma tigela larga, a trama em xadrez e a borda grossa
    for j, (a, z) in enumerate([(2, 19), (2, 19), (3, 18), (3, 18), (4, 17), (5, 16), (7, 14)]):
        for x in range(a, z + 1):
            t.p(x, 9 + j, palha if (x + j) % 2 else palha2)
        t.p(z, 9 + j, palha3); t.p(z - 1, 9 + j, palha2); t.p(a, 9 + j, palha2)
    t.ret(1, 8, 20, 8, palha3); t.ret(2, 8, 18, 8, palha2); t.ret(3, 8, 15, 8, palha)   # a borda, com o brilho
    # as fitas brancas e azuis, presas na borda e caindo pelos lados
    for x, c, comp, lado in [(1, W, 6, -1), (2, n, 5, -1), (20, b, 6, 1), (19, W, 5, 1)]:
        for j in range(comp):
            t.p(x + (lado if (j // 2) % 2 else 0), 9 + j, c)
    t.contorno()
    return t


# Círio de Nazaré (R-d): a berlinda dourada com o vidro, a silhueta do manto dentro (sem rosto), a coroa no alto e as
# flores brancas e amarelas na base, sobre o andor de madeira.
def berlinda():
    t = Tela(20, 28)
    W, Ws, azul, azul2, ouro, ouro2, ouro3 = "#f8fafc", "#cbd5e1", "#1e40af", "#16307e", "#facc15", "#d69e0b", "#9a6a07"
    vidro, vidro2, madeira, madeira2, verde = "#bfdbfe", "#93c5fd", "#7a4a24", "#5a3418", "#2f8f46"
    # a coroa e a cruz no alto
    t.linhas(7, 0, ["..a..", ".aaa.", "..a..", "a.a.a", "abbba"], {"a": ouro, "b": ouro2})
    # a cúpula azul com o friso dourado
    t.elipse(9.5, 8, 6.5, 3.2, azul)
    t.ret(3, 8, 16, 8, azul2)
    for x in range(4, 16, 3):
        t.p(x, 7, ouro); t.p(x + 1, 6, ouro2)
    t.ret(2, 9, 17, 9, ouro); t.ret(2, 10, 17, 10, ouro3)
    # a caixa de vidro com os montantes dourados
    t.ret(3, 11, 16, 20, vidro)
    for x in (3, 4, 15, 16):
        t.ret(x, 11, x, 20, ouro if x in (3, 15) else ouro2)
    for yy in range(12, 20, 3):
        t.p(5, yy, W); t.p(6, yy + 1, vidro2)   # o reflexo no vidro
    # a silhueta do manto: o véu branco por cima e o manto azul em sino, sem rosto
    t.linhas(6, 11, ["...ww...", "..wwww..", "..wsws..", ".wbbbbw.", ".bbbbbb.", ".bbcbbb.", "bbbbbbbb", "bbbcbbbb", "bbbbbbbb"],
             {"w": W, "s": Ws, "b": azul, "c": ouro})
    # a base dourada com as flores e o andor de madeira
    t.ret(1, 21, 18, 22, ouro); t.ret(1, 22, 18, 22, ouro3)
    for x in range(2, 18, 3):
        flor(t, x, 24, W if x % 2 == 0 else ouro, Ws if x % 2 == 0 else ouro3, ouro if x % 2 == 0 else W)
        t.p(x + 1, 24, verde)
    t.ret(0, 26, 19, 27, madeira2); t.ret(0, 26, 19, 26, madeira)
    t.contorno()
    return t


# Día de Muertos (R-d): o altar em três degraus com a toalha roxa e as guirlandas de cempasúchil, o papel picado no
# alto, velas, pan de muerto e porta-retratos sem rosto. Nada de caveira.
def altar_muertos():
    t = Tela(28, 24)
    lar, lar2, roxo, roxo2, ama, rosa = "#f97316", "#c2410c", "#a855f7", "#7e3fc0", "#facc15", "#ec4899"
    W, Ws, pao, pao2, pao3, madeira, cinza, cinza2 = "#f8fafc", "#cbd5e1", "#d98a3d", "#9a5a22", "#f2b36a", "#7a4a24", "#94a3b8", "#64748b"

    def vela(x, base, alta):
        t.ret(x, base - alta + 1, x, base, W); t.p(x, base - alta, ama); t.p(x, base - alta - 1, lar)

    def retrato(x0, y0):   # a moldura dourada com o retrato sem rosto (só o fundo e o ombro)
        t.ret(x0, y0, x0 + 3, y0 + 4, ama); t.ret(x0 + 1, y0 + 1, x0 + 2, y0 + 3, cinza); t.ret(x0 + 1, y0 + 3, x0 + 2, y0 + 3, cinza2)

    def pan(x, base):   # o pan de muerto: o pão redondo com o brilho em cima
        t.ret(x, base - 1, x + 2, base, pao); t.p(x + 1, base - 2, pao); t.p(x + 1, base - 1, pao3); t.ret(x, base, x + 2, base, pao2)

    # os postes e o cordão do papel picado
    for x in (1, 26):
        t.ret(x, 2, x, 22, madeira)
    for x in range(2, 26):
        t.p(x, 2 + (1 if 5 <= x <= 22 else 0), "#4b4453")
    for i, x in enumerate(range(3, 24, 4)):
        c = [lar, roxo, rosa, ama, lar, roxo][i]
        yy = 3 + (1 if 5 <= x <= 22 else 0)
        t.ret(x, yy, x + 2, yy + 2, c); t.p(x + 1, yy + 3, c)
    # os degraus com a toalha roxa, a barra rosa e a guirlanda de cempasúchil na frente
    for (x0, x1, y0, y1) in [(8, 19, 12, 14), (4, 23, 15, 18), (2, 25, 19, 23)]:
        t.ret(x0, y0, x1, y1, roxo)
        t.ret(x1, y0, x1, y1, roxo2)
        t.ret(x0, y1, x1, y1, rosa)
        for x in range(x0, x1 + 1):
            t.p(x, y0, lar if x % 2 else ama)
            if x % 3 == 0:
                t.p(x, y0 + 1, lar2)
    # degrau de cima: dois porta-retratos e a vela no meio
    retrato(9, 7); retrato(15, 7); vela(13, 11, 4); vela(14, 11, 3)
    # degrau do meio: o pan de muerto e uma vela de cada lado
    pan(4, 14); vela(7, 14, 3); vela(20, 14, 3); pan(21, 14)
    # degrau de baixo: as velas altas
    vela(3, 18, 4); vela(24, 18, 4)
    t.contorno()
    return t


PECAS = {"festa-balaio-iemanja": balaio_iemanja, "festa-berlinda": berlinda, "festa-altar-muertos": altar_muertos}


def salvar(nome, tela):
    png = os.path.join(PASTA, nome + ".png")
    fonte = os.path.join(PASTA, nome + ".aseprite")
    tela.imagem().save(png)
    # a fonte .aseprite e o PNG exportado de volta pelo Aseprite (o PNG final sai dele)
    subprocess.run([ASEPRITE, "-b", png, "--save-as", fonte], check=True)
    subprocess.run([ASEPRITE, "-b", fonte, "--save-as", png], check=True)


if __name__ == "__main__":
    for nome in sys.argv[1:] or PECAS:
        salvar(nome, PECAS[nome]())
        print(nome, Image.open(os.path.join(PASTA, nome + ".png")).size)
