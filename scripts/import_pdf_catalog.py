"""Convert the user's rating-by-section PDF text into the Estante JSON schema.

The PDF has no explicit media-type column. The script therefore assigns categories
only when the title can be recognized with reasonable confidence; uncertain items
are marked as 'outro' and needCategoryReview=true for manual correction.
"""
from __future__ import annotations
import argparse
import json
import re
import subprocess
import unicodedata
from collections import Counter
from datetime import date
from pathlib import Path

parser = argparse.ArgumentParser(description='Converte o catálogo em PDF para public/data/obras.json.')
parser.add_argument('pdf', type=Path, help='Caminho do PDF original.')
parser.add_argument('--output', type=Path, default=Path('public/data/obras.json'), help='Arquivo JSON de saída (padrão: public/data/obras.json).')
args = parser.parse_args()
SOURCE_PDF = args.pdf.expanduser().resolve()
OUTPUT = args.output.expanduser()
if not SOURCE_PDF.is_file():
    raise SystemExit(f'PDF não encontrado: {SOURCE_PDF}')
if not OUTPUT.parent.exists():
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)

try:
    extracted = subprocess.run(
        ['pdftotext', '-layout', str(SOURCE_PDF), '-'],
        check=True, capture_output=True, text=True, encoding='utf-8'
    )
except FileNotFoundError:
    raise SystemExit('O comando pdftotext não foi encontrado. Instale o Poppler (pdftotext) e tente novamente.')
except subprocess.CalledProcessError as error:
    raise SystemExit(f'Não foi possível extrair o texto do PDF: {error.stderr or error}')

raw_text = extracted.stdout
source_name = SOURCE_PDF.name

DATE_RE = re.compile(r'(\d{2})/(\d{2})/(\d{2,4})')

# Known multi-line entries whose title wraps to a second PDF line.
WRAP_PREFIXES = (
    'devocionário de nossa senhora de guadalupe',
    'antologia de contos e novelas na língua portuguesa',
    'antologia de famosos discursos brasileiros ii',
    'contos e novelas da língua estrangeira [tomo ii]',
    'saint seiya: os guerreiros do armagedon',
    'o orfanato da srta.peregrine para crianças',
    'contos e novelas de língua estrangeira',
    'colorful stage: uma miku que não sabe cantar',
    'discurso sobre a origem e fundamentos da',
    'fate/grand order: shuukyoku tokuiten - kani jikan',
    'jojo’s bizarre adventure: all-star battle',
    'fate/zero: cafe | fate/zero: onegai! einzbern',
    'as crônicas de gelo e fogo: a tormenta das espadas',
    'liga da justiça: crise nas infinitas terras',
)

# The source does not provide categories. These title lists keep clear cases
# correctly grouped; all other titles are deliberately left for review.
CATEGORY_TITLES = {
    'jogo': [
        'Pokemon Emerald', 'The Forest', 'Dauntless', 'Jurassic World Evolution 3', 'Dishonored',
        'Resident Evil 5', 'Crash of the Titans', 'Firewatch', 'Hades', 'Grim Fandango',
        'Neon White', 'Age of Empires IV', 'Palworld', 'BlazBlue Cross Tag Battle', 'Hi-Fi Rush',
        'Vampire Survivors', 'Gris', 'Final Fantasy XVIII', 'Final Fantasy I', 'Final Fantasy II',
        'Final Fantasy III', 'Final Fantasy IV', 'Final Fantasy V', 'Final Fantasy VI',
        'Final Fantasy VII', 'Final Fantasy IX', 'Final Fantasy X', 'Final Fantasy X-2',
        'Final Fantasy XI', 'Final Fantasy XII', 'Sifu', 'Outer Wilds', 'Balatro', 'Omori',
        'Dead Cells', 'Ultrakill', 'Lies of P', 'Another Crab’s Adventure', 'Persona 5 Tactica',
        'Bloodstained: Ritual of The Night', 'Pokemon Red', 'Pokemon Silver', 'Doom Eternal',
        'Fear & Hunger', 'Red Dead Redemption II', 'Inscription', 'MouthWashing',
        'Castlevania Series (Jogos)', '1000xResist', 'Fate/Grand Order Series', 'Fate/Grand Order: Shuukyoku Tokuiten - Kani Jikan Shinden Solomon', 'Metaphor Refantazio', 'Fate/Hollow Ataraxia', 'The House in Fata Morgana',
        'Hollow Knight: Silksong', 'Sky: Filhos da Luz', 'Sky: Temporada da Migração',
        'Clair Obscur: Expedition 33', 'Kunitsu-Gami: Path of the Goddess', 'Persona 3 Reload',
        'Elden Ring', 'Blasphemous', 'Jurassic World Evolution 2', 'Dune: Spice Wars', 'Celeste',
        'Dune: Spice Wars', 'Dishonored 2', 'Disco Elysium', 'Metaphor Refantazio',
        'Final Fantasy XI', 'Final Fantasy X-2', 'Final Fantasy X', 'Final Fantasy IX',
        'Final Fantasy VII', 'Final Fantasy I', 'Final Fantasy II', 'Final Fantasy III',
        'Final Fantasy IV', 'Final Fantasy V', 'Final Fantasy VI', 'Hades', 'Sifu',
        'Kunitsu-Gami: Path of the Goddess', 'Doom Eternal', 'Elden Ring', 'Blasphemous',
        'Persona 3 Reload', 'Persona 5 Royal', 'Arco de Agartha FGO', 'Quarta Singularidade FGO', 'Terceira Singularidade FGO',
        'Lostbelt 4 FGO', 'Lostbelt 3 FGO', 'Lostbelt II [Götterdämmerung]',
        'LostBelt I [Permafrost]', 'Singularidade 5: FGO', 'Singularidade 2: FGO',
        'Singularidade F (Arco FGO)', 'Pseudo Singularidade Shinjuku',
        'Pseudo Singularidade de Shimousa FGO', 'Pseudo Singularidade de Salem',
        'Arco de Monstadt e Liyue (Genshin)',
    ],
    'anime-manga': [
        'Nanatsu no Tazai', 'Kaiju No. 8', 'Jujutsu Kaisen: Modulo', 'Black Clover',
        'Chainsaw Man', 'The Fragrant Flower Blooms With Dignity', 'Perfect Blue',
        'Kuroko no Basket', 'Demon Slayer: Hashira Training Arc', 'Solo Leveling',
        'The God of Highschool', 'Ajin', 'Boruto: Naruto Next Generations', 'Tokyo Revengers',
        'One Shot Death Note', 'Tate no Yuusha', 'Jujutsu Kaisen', 'Demon Slayer: Castelo Infinito I',
        'Kaiji Parte 4', 'Kaiji Parte 3', 'Kaiji Part I', 'Kaiji Part 2', 'Fate/strange Fake: Whispers of Dawn',
        'Carnival Phantasm', 'Saint Seiya: Os Guerreiros do Armagedon', 'The Fragrant Flower Blooms With Dignity',
        'Sakamoto Days', 'Mushoku Tensei', 'Akame Ga Kill', 'Hells Paradise', 'Blue Lock',
        'The Promised Neverland', 'Saiki Kusuo', 'Naruto', 'Fire Force', 'Kimetsu no Yaiba',
        'Kaijuu n.8', 'DandaDan', 'Kusuriya No Hitorigoto', 'Vinland Saga', 'Dungeon Meshi',
        'Today’s Menu for Emiya Family', 'Samurai X (Rurouni Kenshin)', 'Sousou no Frieren',
        'Saintia Sho', 'Saint Seiya: The Lost Canvas | Gaiden', 'Saint Seiya: Next Dimension',
        'Saint Seiya Episode G', 'SaintSeiya', 'Fate/Zero + Fate/Stay Night',
        'Fate/Kaleid Liner Prisma Illya', 'Fate/Apocrypha', 'Fate/EXTRA: Last Encore',
        'Fate/Zero: Cafe | Fate/Zero: Onegai! Einzbern Soudanshitsu', 'Lord El-Melloi II’s Case Files',
        'Fate/Prototype', 'Yu-Gi-Oh!', 'Yu-Gi-Oh! GX', 'Yu-Gi-Oh! 5D’s',
        'Yu-Gi-Oh! Zexal!', 'Yu-Gi-Oh! Arc-V', 'Yu-Gi-Oh! Sevens', 'Medaka Box', 'Aku no Hana',
        'Yokohama Kaidashi Kikou', 'Yu Yu Hakusho', 'Kiichi!! + VS', 'Higurashi: When They Cry',
        'Ciconia: When They Cry', 'Azumanga Daioh', 'Onani Master Kurosawa', 'Cowboy Bebop',
        'Magi', 'Serial Experiments Lain', 'Umineko', 'Made in Abyss', 'Hajime no Ippo',
        'One Piece', 'Gintama', 'Ashita no Joe', 'JoJo´s Series', 'The World is Mine', 'The Climber',
        'Haikyuu', 'Houseki no Kuni', 'Tengen Toppa Gurren Lagann', 'Monogatari Series',
        'FullMetal Alchemist Brotherhood', 'Mob Psycho 100', 'Devilman: Crybaby', 'Vagabond',
        'Pandora Hearts', 'Oyasumi Punpun', 'Ping Pong', 'Hunter x Hunter', 'Homunculus',
        'Berserk', 'Pluto (Anime)', 'Tokyo Ghoul', 'Jujutsu Kaisen', 'Evangelion Series',
        'Beastars', 'Freesia', 'Fire Punch', 'Komi-san', 'Cyberpunk Edge Runners',
        'Bocchi The Rock!', 'Bungo Stray Dogs', 'Goodbye Eri', 'Dragon Ball Series', 'Death Note',
        'Choujin X', 'One Punch Man', 'Shingeki no Kyojin', 'Rikudou', 'Seven: Sete Crimes Capitais',
        'Slam Dunk', 'Look Back', 'Soul Eater', 'Parasyte', 'Kill la Kill', 'My Broken Mariko',
        'Bleach', 'Boku no Hero', 'Kayuga-Sama: Love is War', 'Omniscient Reader’s Viewpoint',
        'Eu Quero Comer seu Pâncreas', 'Komi-San Não Consegue se Comunicar', 'The First Slam Dunk',
        'Haikyuu!! A Batalha do Lixão', 'X-Men ‘97', 'Another Crab’s Adventure',
    ],
    'quadrinho': [
        'Gandhi (Hq)', 'O Cidadão Incomum', 'Retalhos (Hq)', 'Persépolis', 'Maus',
        'Quadrinhos Doutor Destino', 'Watchmen', 'Fênix: a Ilha', 'Cidade nas Trevas',
        'Procura-se', 'A Marca da Vitória', 'O Herói Improvável da Sala 13-B',
    ],
    'musica': [
        'Álbum Ok Computer', 'Epic The Musical', 'Álbum Trench de Tøp',
    ],
    'serie': [
        'Kamen Rider: Skyrider', 'Dinossauros [Netflix]', 'Alien: Earth', 'O Príncipe Dragão',
        'Lanternas', 'Temporada do Circo [Sky]', 'Temporada da Restauração da Luz [Sky]',
        'Kamen Rider Stronger', 'Kamen Rider Amazon', 'Kamen Rider X', 'Kamen Rider V3',
        'Devil May Cry Netflix S1', 'Castelvania Nocturne (S2)', 'Kamen Rider Ichijo',
        'Ben 10 Series', 'Helluva Boss + Hazbin Hotel', 'Steven Universo', 'Fionna e Cake [S1 & S2]',
        'Fleabag', 'Mr Robot', 'A Lenda de Vox Machina', 'Castlevania Series (Netflix)',
        'Hannibal', 'True Detective', 'Samurai de Olhos Azuis', 'Bojack Horseman',
        'GOT', 'HOD', 'Dark', 'Apenas um Show', 'Cyberpunk: Edgerruners 2', 'Arcane', 'Smiling Friends', 'A Lenda de Vox Machina',
        'Hilda Furacão', 'Cavaleiro da Lua (Série)', 'A Lenda de Vox Machina',
    ],
    'filme': [
        'A Freira II', 'Battleship', 'Jurassic World: Rebirth', 'X-men 3', 'X-men Apocalipse',
        'Alvin e os Esquilos', 'O Intruso', 'X-Men', 'Diabo Veste Prada 2', 'Os Caras Malvados',
        'De Repente uma Família', 'Jurassic World: Domínio', 'Homem-Aranha: Um Novo Dia',
        'Todo Mundo em Pânico 6', 'Fnaf Filme', 'Um Lugar Silencioso Parte 2', 'A Mula (Filme)',
        'Anora', 'Maxxine', 'Chappie', 'Democracia em Vertigem', 'X-Men: Dias de um Futuro Esquecido',
        'Supergirl [2026]', 'Cruella', 'Michael', 'Pixote: A Lei do Mais Fraco', 'Primeiro Amor',
        'Bela e a Fera [2014]', 'Sexta-Feira Muito Louca', 'Heathers', '12 Anos de Escravidão',
        'Os Oito Odiados', 'Um Filme Minecraft', 'Midsommar', 'Capitães de Areia (Filme)',
        'Druk: Mais uma Rodada', 'Resident Evil 3 Remake', 'No Hard Fellings', 'A Sociedade de Neve',
        'Todos Cães vão pro Céu', 'Southpaw', 'Fuga das Galinhas', 'O Irlândes', 'O Intruso', 'Malcolm X', 'Cinderela III', 'Venom II', 'Venom',
        'American History X', 'X: A Marca da Morte', 'Pacific Rim I e II', 'Fome de Poder',
        'Nosferatu', 'Um Lugar Silencioso', 'The Drama', 'Resident Evil [Filme]', 'Estômago',
        'Gnomeu e Julieta', 'Klaus', 'Jogos Vorazes Esperança Parte 1', 'A Hora do Mal', 'Waves',
        'O Abutre', 'O Diabo Veste Prada', 'Quarteto Fantástico: Primeiros Passos', 'Superman',
        '10 Coisas que Odeio em Você', 'Predador: Assassino de Assassinos', 'Guerreiras do Kpop',
        'Thunderbolts*', 'Exterminador do Futuro', 'A Bruxa', 'Wicked', 'Resident Evil 2 Remake',
        'Que Horas Ela Volta?', 'Zona de Interesse', 'Godzilla Minus One', 'A Garota Ideal',
        'Como Eu Era Antes de Você', 'Como Perder um Homem em 10 dias', 'Planeta dos Macacos: A Origem',
        'Scott Pilgrim (Filme)', 'A Rede Social', 'Flashpoint (Animação)', 'Barbie e Castelo de Diamante',
        'Gemas Brutas', 'Os Sem-Floresta', 'Liga da Justiça: Crise nas Infinitas Terras',
        'Clube de Compras Dallas', 'Saint Seiya: A Lenda dos Defensores de Atena',
        'Saint Seiya: Prólogo do Céu', 'Pearl', 'O Pianista', 'Kill Bill: Vol I e II', 'O Menu',
        'Príncipe do Egito', 'Os Banshees de Inisherin', 'A Pior Pessoa do Mundo', 'Logan',
        'Obsessão', 'Vidas Passadas', 'Marty Supreme', 'Bacurau', 'Perfect Days', 'O Agente Secreto',
        'When Harry met Sally', 'Freakier Friday', 'Planeta do Tesouro', 'Legalmente Loira',
        'Loucas Para Casar', 'O Brutalista', 'Ron, Bugado', 'Frankenstein [2025]', 'Garota, Interrompida',
        'Jogos Vorazes Esperança Parte 2', 'Desejo e Reparação', 'Como Treinar seu Dragão [Live Action]',
        'Rocky', 'Shin Kamen Rider', 'Birdman', 'Era uma Vez no Oeste', 'Capitães de Areia',
        'Conclave', 'Manchester a Beira Mar', 'Gone Girl', 'A Caça', 'Pobres Criaturas',
        'Alien: Romulus', 'Alien: O Oitavo Passageiro', 'Antes do Amanhecer', 'Antes do Pôr do Sol',
        'Antes da Meia-Noite', 'Diário de uma Paixão', 'Cisne Negro', 'Juno', 'Duna: Parte Dois', 'Anatomia de uma Queda', 'Entrevista com o Vampiro', 'Carandiru',
        'Drácula', 'Transformers One', 'Sociedade dos Poetas Mortos', 'Meia-Noite em Paris',
        'Fantastic Mr.Fox', 'The Iron Claw', 'Beautiful Boy', 'Uptown Girls', 'Interestellar',
        'Comer, Rezar e Amar', 'Tropa de Elite 2', 'Meninas Malvadas (Mean Girls)', 'Duna (Filme)',
        'Jogos Vorazes: Em Chamas (Filme)', 'Sound of Metal', 'A Lista de Schindler', 'Good Time',
        'Touro Indomável', 'Tudo em Todo Lugar ao mesmo tempo', 'Viagem de Chihiro', 'Wall-e',
        'Pinocchio (Guillermo Del Toro)', 'Guardiões da Galáxia Vol.3', 'As vantagens de ser invisível (Filme)',
        'Barbie (Filme)', 'Cidade de Deus', 'Kung Fu Panda II', 'Little Miss Sunshine', 'La La Land',
        'Ela (Filme)', 'Rogue One', 'Star Wars Saga', 'Hereditário', 'Nada de Novo no Front (Filme e Livro)',
        'O Homem do Norte', 'Megamente', 'Transformers: O Despertar das Feras', 'Gigante de Ferro',
        'Full Metal Jacket', 'Taxi Driver', 'Coringa', 'Deadpool & Wolverine', '500 Dias com Ela',
        'Mamma Mia!', 'Mamma Mia! Here We Go Again', 'Central do Brasil', 'Distrito 9', 'A Substância',
        'The Batman', 'Trem Bala (Filme)', 'Kung Fu Panda', 
    ],
    'livro': [
        'O Cristão e a Política', 'Aprendendo Inteligência', '21 chaves para realização pessoal',
        'A Fé Explicada', 'É Assim que Acaba', 'O Banquete [Dante]', 'Tratado da Vida Elegante',
        'A Odisseia', 'Fahrenheit 451', 'O Jardim Secreto', 'Arco 7 de Re:Zero', 'Arco 8 Re:Zero', 'Arco 9 de Re: Zero', 'Arco do Contrato Eterno de Re:Zero', 'Arco das Estrelas que Gravam História de Re:Zero', 'Arco do Corredor das Memórias: ReZero', 'A famosa invasão dos ursos na sicília', 'O Sorriso do Largato', 'O Homem Duplicado', 'Volume 1 de Lord of the Mysteries',
        'Volume 2 de Lord of the Mysteries', 'Volume 3 de Lord of the Mysteries',
        'Volume 4 de Lord of the Mysteries', 'Trilogia de Livros Fnaf', 'Nunca fui Santa',
        'Poetas Estrangeiros [Edigraf]', 'Lendas, Fábulas e Apólogos',
        'Antologia de Contos e Novelas na Língua Portuguesa', 'Antologia de Famosos Discursos Brasileiros II',
        'Contos e Novelas da Língua Estrangeira [Tomo II]', 'Diário de Fernando',
        'Inquisição: Reinado de Medo', 'Contos de Aprendiz', 'A Arte de Ter Razão',
        'A Arte da Meditação', 'A Arte de Escrever', 'Famosos Discursos Brasileiros (Tomo I)',
        'Devocionário de Nossa Senhora de Guadalupe', 'Assim Falava Zaratustra',
        'Manuscritos Filosóficos-Econômicos', 'Memórias de um Sargento de Milícias',
        'Antologia de Poemas Brasileiros', 'O Banquete [Dante]', 'A Megera Domada',
        'Orgulho, Preconceito e Zumbis', 'Mitologia Para Quem Tem Pressa', 'D.Pedro: A história não contada',
        '1808', '1889', 'Victor Hugo - I Tomo', 'O Orfanato da Srta.Peregrine para crianças peculiares',
        'João do Rio', 'Eva Luna', 'João Ternura', 'Mundo em Caos', 'Petrolina', 'Teoria do Conhecimento',
        'Ouro dentro da cabeça', 'A Caverna dos Titãs', 'A Odisseia', 'Fahrenheit 451',
        'Memórias de um Sargento de Milícias', 'Manuscritos Filosóficos-Econômicos',
        'A Origem das Espécies', 'Germinal', 'Sonhos de Trem', 'Pensamento Mundial [Edigraf]',
        'Poemas de Paulo Leminski', 'Cultura Espiritual', 'Malcolm X', 'Demian',
        'A Educação pela Pedra', 'Sonetos Camões', 'Vestido de Noiva',
        'Discurso sobre a origem e fundamentos da desigualdade entre os homens',
        'Crítica da Razão Prática', 'Paraísos Artificiais', 'O Homem e sua Hora',
        'O Vermelho e o Negro', 'Senhor das Moscas', 'Quincas Borba', 'A Pena e a Lei',
        'As Conchambranças de Quaderna', 'O Apanhador no Campo do Centeio', 'Gente Pobre',
        'Morte e Vida Severina', 'Apologia de Sócrates', 'Iracema', 'Nêmesis', 'Arsene Lupin',
        'Histórias Extraordinárias de Edgar Allan Poe', 'A morte e a morte de quincas berro d’água',
        'Depois de Auschwitz', 'A Desobediência Civil', 'O Livro de Ouro da Mitologia',
        'O Mercador de Veneza', 'Elogio a Loucura', 'As Cabeças Trocadas',
        'Introdução ao Pensamento Epistemológico', 'Os Ratos', 'O Alienista', 'Nove Noites',
        'Um Estudo em Vermelho', 'O Avesso da Pele', 'Confissões', 'Hamlet', 'Hamnet: A Vida Antes de Hamlet',
        'Brasil: Uma Biografia', 'Contos de Terror da Mimi', 'Os Bruzundangas', 'Ratos e Homens',
        'Santuário dos Ventos', 'A Náusea', 'Opisanie Świata', 'A Noite na Taverna',
        'A República do Dragão', 'A Deusa em Chamas', 'A Educação pela Pedra', 'O Homem e sua Hora',
        'A Ética Protestante e o Espírito do Capitalismo', 'Primeiras Estórias', 'Antologia Poética',
        'Fúria Vermelha', 'Meridiano de Sangue', 'O Silmarillion', 'Beren e Lúthien',
        'Os Filhos de Húrin', 'A Queda de Gondolin + Contos Inacabados', 'Kafka à beira-mar',
        'As Crônicas de Gelo e Fogo', 'Fogo e Sangue', 'Duna Saga', 'Guerra e Paz',
        'Grande Sertão Veredas', 'Ilíada e Odisseia', 'Declínio de um Homem',
        'Recordações do Escrivão Isaías Caminha', 'Ulysses', 'Divina Comédia', 'O Mito de Sísifo',
        'O Estrangeiro', 'Crime e Castigo', 'Doutor Jivago', 'A Montanha Mágica',
        'O Senhor dos Anéis (Trilogia)', 'Memórias Póstumas de Brás Cubas', 'Eu e Outras Poesias',
        'Humilhados e Ofendidos', 'Essencial Kafka', 'Admirável Mundo Novo', 'Grandes Esperanças',
        'O Hobbit', 'Manifesto do Partido Comunista', 'O Retrato de Dorian Gray',
        'O Eu Profundo e outros Eus', 'Laranja Mecânica', 'O Evangelho segundo Jesus Cristo',
        'Humano Demasiado Humano', 'Policarpo Quaresma', 'Auto da Compadecida',
        'A Morte de Ivan Ilitch E Senhores e Servos', 'São Bernardo', 'A Política',
        'Memórias do Subsolo', 'O Príncipe', 'O Livro dos Cinco Anéis',
        'Os Sofrimentos do Jovem Werther', 'Vidas Secas', 'O Rei Lear', '1984',
        'O Diário de Anne Frank', 'Ética e Nicômaco', 'O Grande Gatsby', 'O Estranho no Ninho',
        'Don Quixote', 'Felicidade Clandestina / Viagem e vaga música', 'Leviatã', 'Madame Bovary',
        'A Arte da Guerra', 'Coração das Trevas', 'Noites Brancas', 'A Guerra das Papoulas',
    ],
}

def normalise(value: str) -> str:
    value = unicodedata.normalize('NFKD', value.casefold())
    value = ''.join(ch for ch in value if not unicodedata.combining(ch))
    value = value.replace('’', "'").replace('´', "'").replace('`', "'")
    value = re.sub(r'[^a-z0-9]+', ' ', value)
    return ' '.join(value.split())

NORMALISED_MAP = {}
for category, titles in CATEGORY_TITLES.items():
    for title in titles:
        NORMALISED_MAP[normalise(title)] = category

def classify(title: str):
    key = normalise(title)
    if key in NORMALISED_MAP:
        return NORMALISED_MAP[key], False
    # Explicit labels are strong signals and useful for later additions.
    if ' filme' in f' {key} ' or key.endswith(' filme') or ' live action' in key:
        return 'filme', False
    if ' hq' in key or ' quadrinho' in key or ' graphic novel' in key:
        return 'quadrinho', False
    # Strong title-family indicators.
    if any(token in key for token in [' kaisen', ' no yaiba', ' naruto', ' one piece', ' dragon ball', ' kamen rider', ' fate ', ' saint seiya', ' final fantasy']):
        return 'anime-manga' if 'final fantasy' not in key else 'jogo', False
    return 'outro', True

def parse_date(raw_date: str) -> str:
    match = DATE_RE.search(raw_date)
    if not match:
        return ''
    day, month, year = match.groups()
    year = f'20{year}' if len(year) == 2 else year
    try:
        from datetime import date
        date(int(year), int(month), int(day))
    except ValueError:
        return ''
    return f'{year}-{month}-{day}'


def add_entry(raw: str, rating: float, number: int):
    raw = ' '.join(raw.split()).strip()
    raw = re.sub(r'\s*-\s*5\s*$', '', raw).strip()
    raw = re.sub(r'\s*[-–—]\s*$', '', raw).strip()
    date_original = ''
    completed_at = ''
    match = re.search(r'\s*\(([^()]*)\)\s*$', raw)
    if match and DATE_RE.search(match.group(1)):
        date_original = match.group(1).strip()
        completed_at = parse_date(date_original)
        raw = raw[:match.start()].strip()
    title = raw.strip(' -–—')
    if not title:
        return
    category, needs_review = classify(title)
    works.append({
        'id': f'pdf-{number:04d}',
        'title': title,
        'category': category,
        'rating': rating,
        'completedAt': completed_at,
        'sourceDateText': date_original,
        'coverUrl': '',
        'notes': '',
        'creator': '',
        'year': '',
        'source': {'type': 'pdf-import', 'file': source_name},
        'needsCategoryReview': needs_review,
    })

lines = raw_text.splitlines()
current_rating = None
pending = None
works = []

for original_line in lines:
    line = ' '.join(original_line.replace('\u00a0', ' ').split()).strip()
    if not line:
        continue
    heading = re.match(r'^NOTA\s+(\d+(?:[.,]\d+)?)', line, re.I)
    if heading:
        if pending:
            add_entry(pending, current_rating, len(works) + 1)
            pending = None
        current_rating = float(heading.group(1).replace(',', '.'))
        continue
    if current_rating is None or re.fullmatch(r'[⭐️½\s]+', line):
        continue

    lower_pending = (pending or '').casefold()
    line_lower = line.casefold()
    date_only = bool(re.fullmatch(r'\([^()]*\d{2}/\d{2}/\d{2,4}[^()]*\)', line))
    score_only = bool(re.fullmatch(r'-?\s*5\s*', line))
    special_wrap = bool(pending and any(lower_pending.startswith(prefix) for prefix in WRAP_PREFIXES))

    if pending and (date_only or special_wrap):
        pending += ' ' + line
        if date_only or score_only or DATE_RE.search(line) or line_lower in {'peculiares', '- 5'}:
            add_entry(pending, current_rating, len(works) + 1)
            pending = None
        continue

    if pending:
        add_entry(pending, current_rating, len(works) + 1)
        pending = None

    if score_only:
        continue
    # A trailing marker on its own line is not a title.
    if DATE_RE.search(line) or re.search(r'\s*-\s*5\s*$', line) or re.search(r'\s*[-–—]\s*$', line):
        add_entry(line, current_rating, len(works) + 1)
    else:
        pending = line

if pending:
    add_entry(pending, current_rating, len(works) + 1)

payload = {
    'schemaVersion': 2,
    'updatedAt': date.today().isoformat(),
    'importedFrom': source_name,
    'works': works,
}
OUTPUT.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')

print(f'Arquivo gerado: {OUTPUT.resolve()}')
print(f'Obras importadas: {len(works)}')
print('Notas:', dict(sorted(Counter(str(w['rating']) for w in works).items())))
print('Com data:', sum(bool(w['completedAt']) for w in works))
print('Sem data:', sum(not w['completedAt'] for w in works))
print('Categorias:', dict(Counter(w['category'] for w in works)))
print('Categorias para revisar:', sum(w['needsCategoryReview'] for w in works))
print('Datas originais com mais de uma data:', [w['title'] for w in works if '&' in w['sourceDateText']])
