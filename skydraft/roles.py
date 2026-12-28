"""Primary role mapping for the League of Legends champions in the GRID 2025-2026 dataset.

Roles are used for draft-room filtering and composition display only. Flex picks keep
their most common professional role.
"""

ROLE_ORDER = ["Top", "Jungle", "Mid", "ADC", "Support"]

_EXPLICIT = {
    "Aatrox": "Top", "Ahri": "Mid", "Akali": "Mid", "Alistar": "Support", "Ambessa": "Top",
    "Amumu": "Jungle", "Anivia": "Mid", "Annie": "Mid", "Aphelios": "ADC", "Ashe": "ADC",
    "Aurelion Sol": "Mid", "Aurora": "Mid", "Azir": "Mid", "Bard": "Support", "Blitzcrank": "Support",
    "Brand": "Support", "Braum": "Support", "Caitlyn": "ADC", "Camille": "Top", "Cassiopeia": "Mid",
    "Cho'Gath": "Top", "Corki": "Mid", "Darius": "Top", "Diana": "Jungle", "Dr. Mundo": "Top",
    "Draven": "ADC", "Ekko": "Jungle", "Elise": "Jungle", "Ezreal": "ADC", "Fiddlesticks": "Jungle",
    "Fiora": "Top", "Galio": "Mid", "Gangplank": "Top", "Garen": "Top", "Gnar": "Top",
    "Gragas": "Jungle", "Graves": "Jungle", "Gwen": "Top", "Hecarim": "Jungle", "Hwei": "Mid", "Irelia": "Top",
    "Ivern": "Jungle", "Janna": "Support", "Jarvan IV": "Jungle", "Jax": "Top", "Jayce": "Top",
    "Jhin": "ADC", "Jinx": "ADC", "K'Sante": "Top", "Kai'Sa": "ADC", "Kalista": "ADC",
    "Karma": "Support", "Karthus": "Jungle", "Kassadin": "Mid", "Kennen": "Top", "Kha'Zix": "Jungle",
    "Kindred": "Jungle", "Kled": "Top", "Kog'Maw": "ADC", "LeBlanc": "Mid", "Lee Sin": "Jungle",
    "Leona": "Support", "Lillia": "Jungle", "Lissandra": "Mid", "Locke": "Support", "Lucian": "ADC",
    "Lulu": "Support", "Lux": "Support", "Malphite": "Top", "Malzahar": "Mid", "Maokai": "Support",
    "Mel": "Mid", "Milio": "Support", "Miss Fortune": "ADC", "Mordekaiser": "Top", "Morgana": "Support",
    "Naafiri": "Jungle", "Nami": "Support", "Nasus": "Top", "Nautilus": "Support", "Neeko": "Support",
    "Nidalee": "Jungle", "Nilah": "ADC", "Nocturne": "Jungle", "Olaf": "Top", "Orianna": "Mid",
    "Ornn": "Top", "Pantheon": "Support", "Poppy": "Jungle", "Pyke": "Support", "Qiyana": "Mid",
    "Quinn": "Top", "Rakan": "Support", "Rammus": "Jungle", "Rek'Sai": "Jungle", "Rell": "Support",
    "Renata Glasc": "Support", "Renekton": "Top", "Riven": "Top", "Rumble": "Top", "Ryze": "Mid",
    "Sejuani": "Jungle", "Senna": "Support", "Seraphine": "Support", "Sett": "Top", "Shen": "Top",
    "Shyvana": "Jungle", "Singed": "Top", "Sion": "Top", "Sivir": "ADC", "Skarner": "Jungle",
    "Smolder": "ADC", "Sona": "Support", "Soraka": "Support", "Swain": "Support", "Sylas": "Mid",
    "Syndra": "Mid", "Tahm Kench": "Support", "Taliyah": "Mid", "Talon": "Mid", "Taric": "Support",
    "Thresh": "Support", "Tristana": "ADC", "Trundle": "Jungle", "Tryndamere": "Top", "Twisted Fate": "Mid",
    "Twitch": "ADC", "Udyr": "Jungle", "Urgot": "Top", "Varus": "ADC", "Vayne": "ADC",
    "Veigar": "Mid", "Vex": "Mid", "Vi": "Jungle", "Viego": "Jungle", "Viktor": "Mid",
    "Vladimir": "Top", "Volibear": "Jungle", "Warwick": "Jungle", "Wukong": "Jungle", "Xayah": "ADC",
    "Xerath": "Mid", "Xin Zhao": "Jungle", "Yasuo": "Mid", "Yone": "Mid", "Yorick": "Top",
    "Yunara": "ADC", "Yuumi": "Support", "Zaahen": "Top", "Zac": "Jungle", "Zed": "Mid",
    "Zeri": "ADC", "Ziggs": "Mid", "Zilean": "Support", "Zoe": "Mid", "Zyra": "Support",
}


def role_for(champion: str) -> str:
    return _EXPLICIT.get(champion, "Flex")


def role_map(champions: list[str]) -> dict[str, str]:
    return {c: role_for(c) for c in champions}
