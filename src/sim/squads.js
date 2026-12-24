// Who plays for the clubs of the two big leagues: nearly the names you know, and
// roughly their hair and skin. In this order: keeper, right back,
// two centre backs, left back, midfielder, holding midfielder, midfielder, right
// wing, striker, left wing, then the bench (keeper, centre back, left back,
// holding midfielder, midfielder, right wing, striker). After each name: skin (0
// light, 1 tan, 2 brown), hair (c crop, t textured, u bun, d dreads, b bald), y: blond.
const LISTS = `
8 D. Rayya 1c|J. Timbur 2d|W. Salibba 2c|G. Magalhais 1c|R. Calafiory 0u|M. Odegard 0cy|M. Zubimendy 0c|D. Rise 0t|B. Sakka 2c|V. Gyokerez 0cy|E. Ezze 2d|K. Arizabalaga 0c|P. Hincapia 1c|M. Lewis-Skely 2c|C. Norgard 0c|M. Merinno 0c|N. Madueki 2c|K. Haverts 0c
9 E. Martinas 0c|M. Kash 0c|E. Konza 2c|P. Tores 0c|L. Deenya 0c|Y. Tielemens 1c|B. Kamarra 1c|J. McGin 0c|D. Mallen 2c|O. Watkinz 2d|M. Rodgers 1c|M. Bizzot 0b|T. Minks 1c|I. Maatzen 1t|A. Onanna 2c|R. Barkly 0c|E. Buendea 0c|E. Gessand 2c
10 D. Petrovich 0c|A. Smyth 0c|B. Diakita 2c|M. Senessi 0c|A. Truffer 0c|A. Scot 0t|T. Addams 1c|J. Kluiver 1t|A. Adly 1t|F. Evanilsen 1c|M. Tavernear 1c|W. Denis 0c|V. Milosavlevic 0c|J. Soller 0c|L. Kook 0c|R. Cristie 0c|D. Brooke 0t|E. Unall 0c
11 C. Keleher 0c|M. Kayodi 2c|N. Colins 0c|S. van der Burg 0cy|K. Lewis-Poter 1t|M. Jenson 0cy|V. Janelte 0c|M. Damsgard 0t|D. Outtara 2d|I. Tiago 2c|K. Shade 0cy|H. Valdimarson 0cy|K. Ayer 0uy|R. Hendry 2c|J. Hendersen 0c|Y. Yarmoluk 0c|F. Carvallo 0c|K. Furro 2c
12 B. Verbrugen 0ty|J. Veltmann 0c|J. van Heck 0cy|L. Dunc 0c|F. Kadioglo 0c|J. Hinshelwod 0c|C. Balleba 2c|Y. Ayary 1t|Y. Mintay 2c|D. Welback 2c|K. Mitomma 1c|J. Steel 0c|O. Boscagly 0c|M. De Kuyper 0cy|J. Milnor 0c|D. Gomes 1c|B. Grudda 0t|G. Ruter 2d
13 M. Dubravca 0c|K. Wolker 1c|M. Estev 0c|H. Ekdall 0c|Q. Hartmann 0cy|J. Cullin 0c|F. Louis 2c|L. Ugochuku 2c|L. Chaouna 2c|L. Fosta 2c|J. Antony 2d|M. Weise 0c|A. Tuanzeby 2c|L. Pirez 2c|J. Lorent 2c|H. Mejbry 1t|J. Larson 0cy|Z. Fleming 0c
14 R. Sanches 1c|R. Jamez 1c|W. Fofanna 2d|T. Chalobar 2d|M. Cucurela 0u|C. Palmar 1c|M. Caisedo 2c|E. Fernandes 0c|P. Netto 0c|J. Pedru 1c|A. Garnatcho 1ty|F. Jorgenson 0c|L. Colwil 1c|J. Hatto 2d|R. Lavea 2c|A. Santoz 2c|W. Estevau 1t|L. Delapp 0c
15 D. Hendersson 0c|D. Munos 1c|M. Lacrua 2c|C. Richardz 1c|T. Mitchel 2c|D. Kamadda 1t|A. Wartonn 0t|W. Hughs 0cy|I. Sar 2c|J. Matetta 2c|Y. Pinno 1t|W. Benites 0c|J. Canvo 2c|B. Soza 0c|J. Lermma 2d|J. Devenney 0c|B. Jonson 1t|E. Nketia 2c
16 J. Pikford 0cy|J. O’Brian 0c|J. Tarkovski 0c|M. Kean 0c|V. Mikolenko 0cy|K. Dewsbury 0c|I. Gueya 2c|J. Garnar 0c|I. Endiaye 2c|T. Bary 2c|J. Greelish 0uy|M. Traver 0c|J. Branthwait 0cy|A. Aznoo 1t|T. Iroegbunan 2c|C. Alcarez 0c|T. Diblin 0t|N. Betto 2d
17 B. Lenno 0c|K. Tette 1c|J. Andersson 0cy|C. Bassi 2c|A. Robinsen 1c|A. Iwoby 2c|S. Berga 0cy|E. Smith-Roe 0t|H. Willson 0c|R. Jimenes 1c|K. Kevyn 1t|B. Lecompte 0c|J. Cuenka 0c|R. Sesegnon 2c|S. Lukitch 0c|J. Kingg 2t|S. Chukweze 2d|R. Munis 1c
18 L. Pery 1c|J. Bogel 1c|J. Roddon 0c|P. Strike 0c|G. Gudmundson 0cy|A. Stack 0c|E. Ampadoo 2d|S. Longstaf 0c|W. Nyonto 2t|D. Calvert-Lewen 1c|N. Okafour 2c|K. Darlo 1c|J. Biyol 0c|J. Justyn 1c|A. Tanakka 1c|B. Aronson 0cy|D. Jaymes 0c|L. Nmeccha 2c
19 A. Beker 0c|J. Frimpongg 2d|I. Konatay 2c|V. van Dyke 1u|M. Kerkes 0c|D. Szobozlai 0c|R. Gravenberg 2d|A. McAllister 0cy|M. Sallah 1t|A. Izak 1c|C. Gakpoe 1c|G. Mamardashvilli 0c|J. Gomz 2c|A. Robertsen 0c|W. Endow 1c|F. Wirts 0c|F. Kieza 0c|H. Ekitikay 2c
20 G. Donaruma 0c|M. Nunez 1c|R. Diaz 0c|J. Gvardiole 0c|N. O’Riley 1t|B. Sylva 0c|R. Hernandes 0c|P. Fodden 0c|R. Sherki 1c|E. Halaand 0uy|J. Dokku 2d|J. Traford 0c|A. Khusanof 1c|R. Ait-Noury 1t|N. Gonzales 0c|T. Rejnders 1t|A. Semenio 2c|O. Marmush 1c
21 S. Lamens 0c|D. Dallot 0c|M. de Lite 0cy|L. Martinezz 0c|L. Shore 0c|B. Fernandez 0c|C. Casimero 1c|K. Mainu 2c|B. Mbumo 2d|B. Shesko 0c|M. Cunya 1cy|A. Bayindur 0c|L. Yorro 2c|P. Dorgo 2c|M. Ugarta 0c|M. Mownt 0c|A. Diallow 2d|J. Zirkzey 2d
22 N. Pop 0c|K. Tripier 0c|M. Thiow 2c|D. Bern 0c|L. Hal 0t|J. Lynton 2cy|B. Guimares 1c|S. Tonally 0c|J. Murfy 1c|N. Woltemada 0cy|A. Gordan 0cy|A. Ramsdail 0cy|F. Shar 0c|V. Livramenta 1c|L. Mylie 0c|J. Ramsay 1c|A. Elangga 2c|Y. Wisa 2c
23 M. Selz 0c|O. Eina 2c|N. Milenkovich 0c|M. Murilo 1c|N. Willams 0c|M. Gibbs-Whyte 1c|I. Sangary 2c|E. Andersen 0cy|C. Hudson-Odoy 2c|C. Woode 0c|D. Ndoya 2c|J. Victur 1c|F. Moratto 1c|N. Savonna 0c|N. Dominges 0c|J. McAttee 0c|O. Hutchinsen 2d|I. Jezus 2c
24 R. Roefz 0cy|N. Mukielle 2c|D. Balard 0c|O. Aldarete 1c|R. Mandavva 2c|G. Xhakka 0c|N. Sadikki 2c|C. Rigge 0t|C. Talby 1t|B. Brobbi 2c|E. Le Fay 0c|A. Paterson 0c|L. Gertruida 2d|D. Sirkin 0c|D. Neal 0c|H. Diara 2c|S. Adingrah 2c|W. Izidor 2c
25 G. Vicarrio 0c|P. Poro 0c|C. Romerro 0c|M. van der Ven 0cy|D. Udoggie 2c|R. Bentancour 0c|J. Palinha 0c|P. Sarre 2c|M. Kuddus 2c|D. Solankey 2c|X. Simmons 1d|A. Kinski 0c|K. Dansoh 2c|D. Spense 2d|Y. Bisouma 2c|L. Bergval 0cy|R. Kolo-Muanni 2c|R. Charlison 1cy
26 A. Areolla 1c|A. Wan-Bisaka 2c|J. Todibbo 2c|K. Mavropanoss 0c|M. Diouff 2c|M. Fernandas 1c|S. Magasa 2c|T. Soucheck 0c|J. Bowan 0cy|C. Wilsen 2c|C. Sumerville 2d|M. Hermanson 0cy|M. Killman 0c|O. Scarls 1c|F. Pots 0c|G. Rodrigues 0c|L. Gilherme 2c|P. Pabblo 1c
27 J. Saa 0c|J. Chatchoua 2c|S. Bweno 0c|T. Gomez 2c|H. Buenno 0c|J. Gommes 1c|T. Andray 1c|J. Belegarde 2c|J. Arias-Gomez 2c|J. Strand-Larson 0cy|H. Hwange 1c|S. Johnston 0c|L. Krejchi 0c|D. Wolff 0cy|M. Munetsy 2c|F. Lopes 0t|M. Manay 2t|T. Arokodarey 2d
28 T. Courtwa 0c|T. Alexander-Arnald 1c|E. Militow 1c|D. Hoysen 0t|A. Careras 0c|F. Valverdy 0c|A. Chouameni 2c|J. Belingham 1c|R. Goez 2c|K. Embappe 2c|V. Junyor 2d|A. Lunyn 0c|A. Rudigger 2b|F. Mendi 2c|E. Camavinger 2d|A. Gulor 0t|F. Mastantuonno 0c|G. Garsia 0c
29 J. Garcya 0c|J. Kounday 2d|P. Cubarsy 0c|R. Araujjo 1b|A. Baldey 2c|P. Pedry 0c|F. de Yong 0cy|F. Lopaz 0t|L. Yamall 1ty|R. Levandowski 0c|R. Rafinha 1c|W. Shchesny 0c|E. Garcea 0c|G. Martyn 0c|M. Cassado 0c|D. Olmoh 0c|M. Rashfurd 2c|F. Torrez 0c
30 J. Oblack 0c|M. Lorente 0uy|R. Le Normant 0c|D. Hanko 0c|M. Rugeri 0c|P. Barios 0c|J. Kokke 0c|A. Bayena 0t|G. Simeoni 0c|J. Alvarrez 0c|N. Gonzallez 1c|J. Muso 0c|J. Gimenes 0c|J. Gallan 0c|J. Cardozo 1c|T. Almadda 1t|N. Mollina 0cy|A. Sorlott 0cy
31 U. Simmon 0c|J. Aresso 0c|D. Viviann 0c|A. Paredez 0c|Y. Berchice 0c|O. Sanset 0cy|M. Jaureguizar 0c|I. Galareta 0c|I. Wiliams 2c|G. Gurruzeta 0c|N. Wiliams 2d|A. Padila 0c|A. Laport 0c|A. Boyro 2c|M. Vezga 0c|U. Gomaz 0c|A. Berengue 0c|M. Sanady 1c
32 L. Junio 1c|S. Mourinyo 0c|J. Foith 0c|R. Vega 1c|S. Kardona 0c|D. Paregho 0c|S. Comesanna 0c|P. Gaye 2c|T. Bucanan 2d|G. Mikautadse 0c|A. Moleyro 0t|A. Tennas 0c|R. Marrin 0c|A. Pedrazza 0c|T. Partay 2c|M. Solomonn 0c|N. Peppe 2d|A. Peres 0c
33 A. Vales 0c|H. Beyerin 0u|M. Bartrra 0c|N. Souzza 1c|R. Rodrigez 0c|P. Fornalls 0c|S. Amrabatt 1b|G. Lo Chelso 0c|A. Matheuz 2cy|C. Hernandess 1c|A. Ezalzouli 1t|P. Lopess 0c|V. Gomess 0c|J. Firppo 1c|S. Altimirra 0c|F. Iscoe 0c|R. Riquelmi 0c|C. Bakambo 2c
34 I. Raddu 0c|S. Carrera 0c|C. Starfelte 0cy|J. Rodrigess 0c|O. Mingeza 0t|M. Romann 0c|I. Moribba 2c|H. Sotello 0c|B. Zaragosa 0c|B. Iglesiaz 0c|F. Jutgla 0c|I. Vilar 0c|M. Alonzo 0c|M. Ristich 0c|I. Morriba 2c|F. Servi 0c|W. Swedburg 0cy|I. Aspaz 0c
35 A. Batala 0c|A. Ratsiu 0c|F. Lejune 0c|P. Sisse 2c|P. Chavaria 0c|I. Palason 0c|U. Lopezz 0c|O. Valentine 0c|J. de Frutoz 0c|S. Camelo 0c|A. Garssia 0c|D. Cardenaz 0c|L. Felippe 1c|A. Espinno 0c|G. Gumbaw 0c|P. Dias 0c|I. Akomach 1t|A. Alemau 1c
36 S. Herera 0c|V. Rozier 2c|A. Catenna 0c|E. Boyommo 2c|A. Bretonez 0c|J. Moncayolla 0c|L. Toro 0c|A. Oros 0c|R. Garzia 0c|A. Budimire 0c|V. Munoss 1t|A. Fernandiz 0c|J. Herando 0c|J. Cruss 0c|I. Munyoz 0c|M. Gomeze 0c|K. Barha 0c|R. Garcija 0c
37 L. Romman 0c|M. Moray 0c|M. Valyent 0c|A. Raiyo 0c|J. Mohica 2c|S. Dardar 0c|S. Kosta 1c|M. Morlanez 0c|T. Assano 1c|V. Muricki 0c|J. Virgilli 0t|L. Bergstrome 0cy|M. Kumbula 0c|T. Latto 0c|O. Mascarel 0c|P. Tore 0c|A. Sanchess 0c|A. Pratz 0c
38 A. Remirro 0c|J. Aramburo 1c|I. Zubeldya 0c|D. Caleta-Carr 0c|S. Gomis 0c|B. Mendes 0c|J. Gorrochategi 0c|B. Turientes 0c|T. Kubbo 1t|M. Oyarzaball 0c|G. Gedes 1c|U. Marero 0c|A. Elustondoh 0c|A. Munjoz 0c|Y. Herrerra 1c|C. Solerr 0c|A. Barenetxea 0c|O. Oskarson 0cy
39 J. Agirezabala 0c|D. Foulkier 2c|C. Tarega 0c|J. Copette 0c|J. Gaya 0c|J. Guera 0c|P. Pepellu 0c|B. Santamarria 0c|L. Rioha 0c|H. Durro 0c|D. Lopez-Noguera 0t|S. Dimitrievsky 0c|M. Diakaby 2c|J. Vasquez 0c|F. Ugrinich 0c|A. Almeyda 1t|L. Ramasani 2c|A. Danjumma 2c
40 D. Sorya 0c|J. Iglesiass 0c|D. Dakonnam 2c|D. Duartte 1c|D. Ricco 0c|L. Mila 0c|M. Arambary 0c|M. Martinn 0c|A. Sancriss 0c|A. Lizo 0c|C. da Kosta 0c|J. Letachek 0c|A. Abkar 1c|D. Davincy 1c|Y. Neyoo 2c|M. Bekushe 0c|K. Femenya 0c|B. Mayorral 0c
41 M. Dmitrovich 0c|O. El Hilaly 1t|L. Cabrerra 0c|F. Callero 0c|C. Romeroh 0c|E. Exposita 0c|P. Lozzano 0c|R. Terats 0c|T. Dolann 1t|R. Fernandis 0c|P. Milya 0c|A. Fortunyo 0c|C. Reidel 1c|J. Salinnas 0c|U. Gonzalles 0c|C. Pikel 2c|A. Rocka 0c|K. Garcija 0c
42 A. Siverra 0c|J. Otho 0c|N. Tenalia 0c|J. Pachecco 0c|V. Paradda 0c|A. Gevara 0c|A. Blanca 0c|J. Guridy 0c|C. Vicentte 0c|L. Boyay 0c|A. Rebach 1t|R. Fernandez-Lopez 0c|F. Garses 0c|Y. Enriques 1c|P. Ibanyez 0c|D. Suares 0c|G. Calebbe 1c|T. Martinas 0c
43 P. Gazaniga 0c|A. Martinnez 0c|V. Reiss 1c|D. Blinde 0c|A. Morenno 0c|I. Marton 0c|A. Wizel 2c|A. Ounahy 1t|V. Tsigankov 0c|V. Vanatt 0c|B. Gill 0u|D. Livakovich 0c|A. Francez 0c|H. Rincone 0c|J. Soliss 1c|T. Lemarr 1c|Y. Asprila 2c|C. Stuany 0c
44 O. Vlachodimoss 0c|J. Carmonna 0c|M. Marcau 1c|C. Azpilicuetta 0c|G. Suazzo 1c|D. Sowe 2c|L. Agoumay 2c|N. Gudelje 0c|R. Vargaz 0t|I. Romeiro 0c|C. Ejuka 2d|O. Nylande 0cy|T. Nianzo 2c|F. Cardosso 0c|B. Mendye 2c|J. Jordann 0c|A. Januzai 0c|A. Addamz 2d
45 M. Rian 0c|J. Tolyan 0c|U. Elgezaball 0c|A. de la Fuentte 0c|M. Sanchis 0c|I. Losadda 0c|J. Olasagastti 0c|P. Martines 0c|R. Brugge 0c|K. Etta-Eyongg 2c|C. Alvarezz 0c|P. Cunyat 0c|A. Dellacour 0c|D. Pampinn 0c|U. Vensedor 0c|O. Rei 0c|G. Koyalipo 2c|I. Romerra 0c
46 I. Penya 0c|A. Nunyez 0c|D. Afengruber 0cy|P. Bigass 0c|G. Valerra 0t|A. Febass 0c|M. Aguaddo 0c|R. Mendosa 0t|J. Hosan 0c|A. Silvia 0c|A. Rodrigas 0c|M. Dituroh 0c|V. Chuste 0c|A. Pedroza 0c|F. Redonddo 0c|M. Netho 0c|G. Dianganna 2c|R. Mirr 0c
47 A. Escandel 0c|N. Vidall 0c|D. Calvoh 0c|D. Costaz 0c|R. Alhasane 2c|A. Reinna 0c|K. Sibbo 2c|L. Ilitch 0c|H. Hasan 1t|S. Rondonn 2c|I. Chayra 1t|H. Moldovann 0c|D. Karmo 2c|J. Lopezo 0c|S. Colombato 0c|S. Cazorlla 0c|A. Fores 0c|F. Vinyas 0c
`;
const HAIR = 'ctudb', BLOND = '#d0a663';
/** By club: { name, look: { skin, hair, hairColour } } for every place in the squad. */
const PEOPLE = Object.fromEntries(LISTS.trim().split('\n').map((line) => {
  const [, id, rest] = line.match(/^(\d+) (.*)$/);
  const list = rest.split('|');
  for (const [i, j] of [[1, 4], [8, 10]]) [list[i], list[j]] = [list[j], list[i]]; // on the pitch the left side comes first
  return [id, list.map((s) => {
    const [, name, skin, hair, fair] = s.match(/^(.*) (\d)([a-z])(y?)$/);
    return { name, look: { skin: Number(skin), hair: HAIR.indexOf(hair), ...(fair && { hairColour: BLOND }) } };
  })];
}));
export const peopleOf = (club) => PEOPLE[club] || null;
/** How people in a career look who are somebody: by their id. */
export const FACES = new Map();
export const lookFor = (club, squad) => (squad >= 100 ? FACES.get(squad) : PEOPLE[club]?.[squad]?.look);
