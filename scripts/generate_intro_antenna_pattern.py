"""Render the illustrative antenna pattern used by the introductory practice."""
from io import StringIO
import math
from pathlib import Path
import re


ROOT = Path(__file__).resolve().parents[1]
PEAK_DBI = 9.0
FLOOR_DBI = -20.0


def gain_dbi(theta: float) -> float:
    """Ideal lossless axisymmetric forward cosine pattern, angle in radians.

    g(theta) = g_max * cos(theta)^n in the forward hemisphere, zero elsewhere.
    n = g_max / 2 - 1 makes the full-sphere mean linear gain equal to one.
    This is an illustrative pattern, not a measured antenna specification.
    """
    cosine = math.cos(theta)
    if cosine <= 0:
        return -math.inf
    maximum = 10 ** (PEAK_DBI / 10)
    exponent = maximum / 2 - 1
    return PEAK_DBI + 10 * exponent * math.log10(cosine)


def main() -> None:
    import matplotlib
    matplotlib.use("Agg")
    matplotlib.rcParams.update({
        "svg.fonttype": "none",
        "svg.hashsalt": "intro-antenna-pattern",
        "font.family": "DejaVu Sans",
        "font.size": 16,
        "text.color": "#183037",
        "axes.labelcolor": "#183037",
        "xtick.color": "#183037",
        "ytick.color": "#183037",
    })
    import matplotlib.pyplot as plt

    fig, axis = plt.subplots(figsize=(7, 6), subplot_kw={"projection": "polar"})
    fig.patch.set_alpha(0)
    axis.set_facecolor("none")
    theta = [i * math.pi / 720 for i in range(1441)]
    axis.plot(theta, [0.0] * len(theta), color="#486067", linewidth=2.2, linestyle=(0, (5, 4)))
    axis.plot(theta, [max(FLOOR_DBI, gain_dbi(t)) for t in theta], color="#075c67", linewidth=2.8)
    axis.set_theta_zero_location("E")
    axis.set_thetagrids(range(0, 360, 45))
    axis.set_ylim(FLOOR_DBI, 10)
    axis.set_yticks([-10, 0, 10], labels=["−10", "0", "+10"])
    axis.set_rlabel_position(120)
    axis.grid(color="#c8d8d8", linewidth=0.9)
    axis.spines["polar"].set_edgecolor("#c8d8d8")
    fig.subplots_adjust(left=0.1, right=0.9, bottom=0.09, top=0.92)
    fig.text(0.02, 0.99, "Усиление, дБи", va="top", fontsize=13)

    stream = StringIO()
    fig.savefig(stream, format="svg", transparent=True, metadata={"Date": None})
    plt.close(fig)
    svg = stream.getvalue()
    svg = svg[svg.index("<svg "):]
    svg = re.sub(r'width="[^"]+" height="[^"]+"', '', svg, count=1)
    svg = svg.replace('<svg ', '<svg class="intro-pattern-svg" role="img" aria-labelledby="intro-pattern-title intro-pattern-desc" ', 1)
    head = svg.index('>') + 1
    svg = svg[:head] + (
        '<title id="intro-pattern-title">Диаграмма направленности: изотропная антенна и направленная с максимумом 9 дБи</title>'
        '<desc id="intro-pattern-desc">Полярный срез. Угол ноль направлен вправо, главный лепесток направленной антенны имеет максимум 9 дБи. Изотропная антенна показана пунктирным кругом 0 дБи. Общая радиальная шкала от минус 20 до плюс 10 дБи.</desc>'
    ) + svg[head:]
    for color, variable in {
        "#183037": "var(--ink)", "#486067": "var(--muted)",
        "#075c67": "var(--accent)", "#c8d8d8": "var(--line)",
    }.items():
        svg = svg.replace(color, variable)
    svg = svg.replace('*{stroke-linejoin:', '.intro-pattern-svg *{stroke-linejoin:')
    svg = svg.replace("font-family: 'DejaVu Sans'", "font-family: system-ui, sans-serif")
    svg = "\n".join(line.rstrip() for line in svg.splitlines()) + "\n"
    target = ROOT / "course" / "_includes" / "intro-antenna-pattern.html"
    target.write_text(svg, encoding="utf-8")
    print(target.relative_to(ROOT))


if __name__ == "__main__":
    main()
