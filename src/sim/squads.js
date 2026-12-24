import { BEFORE } from './squadsBefore.js';

// Who plays for the clubs of the big leagues and the two below them, as of December 2026:
// nearly the names you know, and roughly their hair and skin. In this order: keeper, right back,
// two centre backs, left back, midfielder, holding midfielder, midfielder, right
// wing, striker, left wing, then the bench (keeper, centre back, left back,
// holding midfielder, midfielder, right wing, striker). After each name: skin (0
// light, 1 tan, 2 brown), hair (c crop, t textured, u bun, d dreads, b bald), y: blond.
const LISTS = `
8 D. Rayya 1c|J. Timbur 2d|W. Salibba 2c|G. Magalhais 1c|R. Calafiory 0u|M. Odegard 0cy|M. Zubimendy 0c|D. Rise 0t|B. Sakka 2c|V. Gyokerez 0cy|E. Ezze 2d|K. Arizabalaga 0c|E. Konza 2c|P. Hincapia 1c|B. Guimares 1c|M. Merinno 0c|N. Madueki 2c|K. Haverts 0c
9 Z. Suzuky 2c|M. Kash 0c|V. Lindelov 0cy|P. Tores 0c|I. Maatzen 1t|J. McGin 0c|B. Kamarra 1c|A. Onanna 2c|I. Mbayi 2c|N. Jaksen 2d|A. Garnatcho 1ty|M. Bizzot 0b|T. Harwood-Belis 0c|M. Rugeri 0c|J. Gommes 1c|L. Goretska 0c|E. Buendea 0c|T. Abrahem 2d
10 D. Petrovich 0c|J. Sanchess 0c|B. Diakita 2c|A. Sylva 0c|A. Truffer 0c|A. Scot 0t|T. Addams 1c|J. Kluiver 1t|A. Adly 1t|F. Evanilsen 1c|M. Tavernear 1c|M. Di Gregoryo 0c|V. Milosavlevic 0c|J. Soller 0c|L. Kook 0c|R. Cristie 0c|R. Rayann 1c|E. Kroupy 1c
11 C. Keleher 0c|M. Kayodi 2c|N. Colins 0c|S. van der Burg 0cy|M. Diouff 2c|M. Jenson 0cy|M. Sangary 2c|M. Damsgard 0t|D. Outtara 2d|I. Tiago 2c|K. Shade 0cy|H. Valdimarson 0cy|K. Ayer 0uy|R. Hendry 2c|Y. Yarmoluk 0c|V. Janelte 0c|J. Antony 2d|C. Wilsen 2c
12 B. Verbrugen 0ty|M. Wiefer 0cy|L. Dunc 0c|P. Strike 0c|F. Kadioglo 0c|J. Hinshelwod 0c|C. Andrez 0c|D. Gomes 1c|Y. Mintay 2c|G. Ruter 2d|K. Mitomma 1c|J. Steel 0c|L. Vuskovich 0c|M. De Kuyper 0cy|P. Gros 0c|Y. Ayary 1t|I. Osmen 2c|C. Kostoulaz 0t
13 M. Weise 0c|K. Wolker 1c|A. Ahmedhodzich 0c|H. Ekdall 0c|L. Pirez 2c|J. Cullin 0c|U. Raghuber 1c|H. Mejbry 1t|M. Edwarts 1t|A. Broia 0c|L. Ramasani 2c|G. Cuder 0c|B. Humfreys 2c|O. Sonni 0cy|J. Lorent 2c|A. Ramsay 1c|Z. Amdouny 1t|J. Vardi 0c
14 E. Martinas 0c|R. Jamez 1c|L. Colwil 1c|M. Lacrua 2c|J. Hatto 2d|C. Palmar 1c|M. Caisedo 2c|M. Rodgers 1c|P. Netto 0c|J. Pedru 1c|W. Estevau 1t|M. Pender 0c|W. Fofanna 2d|P. Chavaria 0c|R. Lavea 2c|V. Barko 0t|G. Kenda 2c|D. Welback 2c
15 D. Hendersson 0c|O. Mingeza 0t|C. Richardz 1c|J. Canvo 2c|T. Mitchel 2c|D. Kamadda 1t|A. Wartonn 0t|Q. Timbur 2d|I. Sar 2c|J. Matetta 2c|Y. Pinno 1t|W. Benites 0c|A. Dissasi 2c|B. Chilwel 0c|J. Lermma 2d|W. Hughs 0cy|D. Osoryo 1c|J. Strand-Larson 0cy
16 J. Pikford 0cy|J. O’Brian 0c|J. Tarkovski 0c|J. Branthwait 0cy|V. Mikolenko 0cy|K. Dewsbury 0c|C. Norgard 0c|J. Garnar 0c|B. Jonson 1t|T. Bary 2c|J. Greelish 0uy|M. Traver 0c|M. Kean 0c|A. Maitland-Nile 2c|H. Hackny 0c|C. Alcarez 0c|T. Diblin 0t|T. Gorge 1t
17 B. Lenno 0c|K. Tette 1c|J. Andersson 0cy|C. Bassi 2c|A. Robinsen 1c|A. Iwoby 2c|S. Berga 0cy|E. Smith-Roe 0t|O. Bob 1c|R. Munis 1c|K. Kevyn 1t|B. Lecompte 0c|J. Cuenka 0c|R. Sesegnon 2c|H. Larson 0cy|J. Kingg 2t|C. Palacioz 0c|G. Garsia 0c
18 J. Traford 0c|J. Bogel 1c|J. Roddon 0c|J. Biyol 0c|G. Gudmundson 0cy|A. Stack 0c|E. Ampadoo 2d|A. Tanakka 1c|H. Willson 0c|D. Calvert-Lewen 1c|N. Okafour 2c|M. Zetterar 0c|T. Muharemovich 0c|J. Justyn 1c|S. Longstaf 0c|B. Aronson 0cy|D. Jaymes 0c|L. Nmeccha 2c
19 A. Beker 0c|J. Frimpongg 2d|V. van Dyke 1u|J. Jakett 1c|M. Kerkes 0c|D. Szobozlai 0c|R. Gravenberg 2d|F. Wirts 0c|B. Barkola 1c|A. Izak 1c|C. Gakpoe 1c|G. Mamardashvilli 0c|R. Araujjo 1b|K. Tsimikaz 0c|W. Endow 1c|A. McAllister 0cy|F. Kieza 0c|H. Ekitikay 2c
20 G. Donaruma 0c|M. Nunez 1c|R. Diaz 0c|M. Guehy 2c|N. O’Riley 1t|E. Fernandes 0c|E. Andersen 0cy|R. Sherki 1c|A. Semenio 2c|E. Halaand 0uy|J. Dokku 2d|G. Rully 0c|J. Gvardiole 0c|R. Ait-Noury 1t|M. Kovacich 0cy|P. Fodden 0c|I. Endiaye 2c|A. Alann 1t
21 S. Lamens 0c|D. Dallot 0c|M. de Lite 0cy|L. Martinezz 0c|L. Shore 0c|B. Fernandez 0c|C. Balleba 2c|K. Mainu 2c|B. Mbumo 2d|B. Shesko 0c|M. Cunya 1cy|K. Darlo 1c|L. Yorro 2c|P. Dorgo 2c|A. Santoz 2c|Y. Tielemens 1c|A. Diallow 2d|M. Rashfurd 2c
22 N. Pop 0c|V. Livramenta 1c|M. Thiow 2c|S. Bottman 0c|L. Hal 0t|J. Lynton 2cy|N. Gonzales 0c|L. Mylie 0c|A. Elangga 2c|Y. Wisa 2c|H. Barnez 0c|L. Hornichek 0c|F. Shar 0c|D. Bern 0c|S. Stoor 0c|J. Ramsay 1c|J. Murfy 1c|W. Osulla 2c
23 M. Selz 0c|D. Munos 1c|N. Milenkovich 0c|M. Murilo 1c|N. Willams 0c|M. Gibbs-Whyte 1c|I. Sangary 2c|N. Dominges 0c|D. Ndoya 2c|I. Jezus 2c|C. Hudson-Odoy 2c|J. Victur 1c|O. Diomandey 2c|O. Eina 2c|X. Shlager 0c|J. McAttee 0c|A. Kalimuenda 2c|L. Delapp 0c
24 R. Roefz 0cy|N. Mukielle 2c|D. Balard 0c|O. Aldarete 1c|R. Mandavva 2c|G. Xhakka 0c|N. Sadikki 2c|H. Diara 2c|C. Talby 1t|B. Brobbi 2c|E. Le Fay 0c|M. Elborg 0cy|K. Dansoh 2c|D. Methaly 1c|D. Neal 0c|C. Rigge 0t|M. Foffana 2c|W. Izidor 2c
25 A. Kinski 0c|P. Poro 0c|J. van Heck 0cy|M. van der Ven 0cy|D. Udoggie 2c|X. Simmons 1d|R. Bentancour 0c|S. Tonally 0c|M. Kuddus 2c|D. Solankey 2c|S. Savvio 1c|M. Dubravca 0c|M. Senessi 0c|A. Robertsen 0c|M. Fernandas 1c|J. Maddisen 0c|O. Marmush 1c|R. Charlison 1cy
26 M. Hermanson 0cy|K. Walker-Petters 2c|K. Mavropanoss 0c|M. Killman 0c|O. Scarls 1c|A. Engelz 0cy|S. Magasa 2c|T. Soucheck 0c|J. Bowan 0cy|V. Castelanos 0c|M. Solomonn 0c|A. Areolla 1c|F. Moratto 1c|A. Boyro 2c|E. Alvares 1c|D. Mukassa 2c|K. Lamadrit 1c|J. Pirou 1c
27 J. Saa 0c|J. Chatchoua 2c|Y. Moskera 2c|T. Gomez 2c|H. Buenno 0c|J. Jaymes 1c|T. Andray 1c|J. Belegarde 2c|R. Gomess 0c|R. Jimenes 1c|M. Manay 2t|J. Virginya 0c|L. Krejchi 0c|G. Connan 2c|M. Munetsy 2c|T. Doyel 0c|R. Saeed 1c|A. Armstrang 0c
28 T. Courtwa 0c|T. Alexander-Arnald 1c|I. Konatay 2c|D. Hoysen 0t|M. Cucurela 0u|J. Belingham 1c|A. Chouameni 2c|F. Valverdy 0c|Y. Diomandey 2c|K. Embappe 2c|V. Junyor 2d|A. Lunyn 0c|E. Militow 1c|A. Careras 0c|E. Camavinger 2d|B. Sylva 0c|R. Goez 2c|E. Endrik 1c
29 J. Garcya 0c|J. Kounday 2d|P. Cubarsy 0c|E. Garcea 0c|A. Baldey 2c|P. Pedry 0c|R. Hernandes 0c|F. Lopaz 0t|L. Yamall 1ty|G. Jezuz 1c|R. Rafinha 1c|W. Shchesny 0c|A. Cristensen 0cy|J. Kancelo 1c|F. de Yong 0cy|D. Olmoh 0c|A. Gordan 0cy|K. Ademy 2c
30 J. Oblack 0c|M. Lorente 0uy|C. Romerro 0c|D. Hanko 0c|A. Grimalda 0c|P. Barios 0c|M. Hyulmand 0cy|A. Bayena 0t|G. Simeoni 0c|J. Alvarrez 0c|A. Lukman 2c|J. Muso 0c|R. Le Normant 0c|M. Pubil 0t|J. Kokke 0c|J. Cardozo 1c|L. Kang-Inn 1t|A. Sorlott 0cy
31 U. Simmon 0c|J. Aresso 0c|D. Viviann 0c|A. Laport 0c|Y. Berchice 0c|O. Sanset 0cy|M. Jaureguizar 0c|I. Galareta 0c|I. Wiliams 2c|G. Gurruzeta 0c|N. Wiliams 2d|A. Padila 0c|A. Paredez 0c|J. Luis-Jan 2c|B. Pradoz 0c|A. Reggo 0c|A. Berengue 0c|M. Sanady 1c
32 L. Junio 1c|S. Mourinyo 0c|J. Foith 0c|R. Vega 1c|S. Kardona 0c|S. Comesanna 0c|P. Gaye 2c|N. Saliva 1c|N. Peppe 2d|G. Mikautadse 0c|A. Moleyro 0t|P. Gulachi 0c|L. Kosta 2c|C. Romeroh 0c|A. Diatah 2c|C. Macya 0c|T. Bucanan 2d|A. Peres 0c
33 A. Vales 0c|H. Beyerin 0u|M. Bartrra 0c|N. Souzza 1c|F. Garsiya 0c|P. Fornalls 0c|M. Rocca 0c|G. Lo Chelso 0c|A. Matheuz 2cy|C. Hernandess 1c|A. Ezalzouli 1t|D. Condeh 0c|D. Lorente 0c|J. Firppo 1c|N. Deosa 2c|F. Iscoe 0c|R. Riquelmi 0c|T. Parot 0c
34 I. Raddu 0c|S. Carrera 0c|C. Starfelte 0cy|J. Rodrigess 0c|M. Alonzo 0c|A. Febass 0c|I. Moribba 2c|H. Alvares 0c|F. Jutgla 0c|B. Iglesiaz 0c|W. Swedburg 0cy|A. Bayindur 0c|Y. Laggo 0c|J. Gallan 0c|M. Romann 0c|P. Duranne 0c|J. El-Abdelaoui 1t|I. Aspaz 0c
35 A. Batala 0c|A. Ratsiu 0c|F. Lejune 0c|L. Felippe 1c|A. Pedrossa 0c|U. Lopezz 0c|P. Sisse 2c|I. Palason 0c|J. de Frutoz 0c|A. Alemau 1c|A. Garssia 0c|D. Cardenaz 0c|M. Kumbula 0c|J. Vertroud 1c|O. Valentine 0c|P. Dias 0c|F. Peress 0c|S. Camelo 0c
36 S. Herera 0c|V. Rozier 2c|A. Catenna 0c|E. Boyommo 2c|A. Bretonez 0c|J. Moncayolla 0c|L. Toro 0c|A. Oros 0c|R. Garzia 0c|A. Budimire 0c|R. Morro 0c|A. Fernandiz 0c|J. Herando 0c|D. Ricco 0c|I. Munyoz 0c|M. Gomeze 0c|R. Del Castilo 0c|R. Garcija 0c
37 A. Tennas 0c|A. Puigmall 0c|M. Valyent 0c|A. Raiyo 0c|T. Latto 0c|S. Dardar 0c|A. Salla 0c|M. Morlanez 0c|Z. Luvumbu 2c|A. Buksha 0c|D. Lunna 1c|L. Bergstrome 0cy|D. Lopess 0c|A. Morenoh 0c|A. Sanchess 0c|P. Tore 0c|A. Rocca 0c|A. Pratz 0c
38 A. Remirro 0c|J. Aramburo 1c|I. Zubeldya 0c|J. Martinh 0c|S. Gomis 0c|B. Turientes 0c|J. Gorrochategi 0c|L. Suchich 0cy|T. Kubbo 1t|M. Oyarzaball 0c|G. Gedes 1c|U. Marero 0c|M. Sarre 2c|A. Munjoz 0c|Y. Herrerra 1c|C. Solerr 0c|A. Barenetxea 0c|O. Oskarson 0cy
39 S. Dimitrievsky 0c|A. Martinnez 0c|C. Tarega 0c|J. Copette 0c|J. Gaya 0c|J. Guera 0c|P. Pepellu 0c|F. Ugrinich 0c|D. Lopez-Noguera 0t|H. Durro 0c|L. Rioha 0c|C. Riverro 0c|M. Diakaby 2c|J. Vasquez 0c|G. Rodrigues 0c|H. Eliot 0t|A. Danjumma 2c|U. Sadik 2c
40 D. Sorya 0c|D. Carvahal 0c|D. Dakonnam 2c|Z. Romeroz 0c|J. Mohica 2c|M. Martinn 0c|N. Gudelje 0c|O. Mangalla 2c|C. Utche 2c|B. Mayorral 0c|M. Satriani 0c|J. Letachek 0c|A. Abkar 1c|D. Davincy 1c|R. Terats 0c|F. Serano 0c|J. Juanmy 0c|E. Unall 0c
41 M. Dmitrovich 0c|O. El Hilaly 1t|C. Reidel 1c|L. Cabrerra 0c|Q. Hartmann 0cy|E. Exposita 0c|U. Gonzalles 0c|P. Lozzano 0c|T. Dolann 1t|R. Fernandis 0c|B. Zaragosa 0c|A. Fortunyo 0c|U. Nunyes 0c|R. Hinoho 0c|G. Moskardo 1c|A. Calatrave 0c|J. Puaddo 0c|P. Milya 0c
42 A. Siverra 0c|J. Otho 0c|N. Tenalia 0c|F. Garses 0c|Y. Enriques 1c|A. Blanca 0c|A. Gevara 0c|C. Alenna 0cy|A. Peress 0c|T. Martinis 0c|A. Rebach 1t|A. Rodrigez 0c|N. Valentiny 0c|V. Koskki 0cy|P. Ibanyez 0c|D. Suares 0c|H. Novoah 0c|L. Boyay 0c
43 P. Gazaniga 0c|M. Moray 0c|A. Francez 0c|A. Mummin 2c|A. Morenno 0c|F. Beltrann 0c|I. Morantte 0c|D. van der Beek 0cy|C. Peretz 0c|V. Vanatt 0c|B. Gill 0u|V. Krapivtsov 0c|D. Lopezo 0c|J. Bonyar 0c|I. Gonsalez 0c|U. Hernandiz 0c|Y. Asprila 2d|C. Stuanni 0c
44 O. Vlachodimoss 0c|J. Carmonna 0c|A. Castrinn 0c|K. Sallas 0c|G. Suazzo 1c|J. Guridy 0c|L. Agoumay 2c|Y. Foffana 2c|R. Vargaz 0t|I. Romeiro 0c|F. Coreia 1c|F. Gonsales 0c|M. Marcau 1c|J. Diass 0c|G. Kochorashvilli 0c|P. Fernandess 0c|C. Ejuka 2d|L. Stasin 0c
45 M. Rian 0c|J. Tolyan 0c|A. Dellah 0c|A. Mandy 1c|M. Sanchis 0c|J. Olasagastti 0c|O. Reyy 0c|E. Bardelly 1c|R. Brugge 0c|K. Etta-Eyongg 2c|I. Romerro 0c|P. Kampos 0c|J. Cabelo 0c|V. Garzia 0c|H. Sotello 0c|D. Requenna 0c|Y. Musuay 2c|P. Ratkow 0c
46 M. Dituroh 0c|B. Sangaray 2c|V. Chuste 0c|P. Bigass 0c|R. Reviwo 0c|M. Aguaddo 0c|F. Redonddo 0c|F. Buonanote 0t|T. Morentte 0c|F. Ninyo 0c|G. Valerra 0t|A. Iturbi 0c|B. Diabby 2c|R. Sanchiz 0c|M. Netho 0c|T. Lemarr 1c|L. Sepeda 1c|E. Ponse 0c
47 A. Escandel 0c|N. Vidall 0c|D. Calvoh 0c|D. Costaz 0c|J. Cruss 0c|A. Reinna 0c|Y. Lashab 1t|M. Gotti 0c|J. Gonsalo 0c|C. Ramoss 1c|I. Chayra 1t|M. Narvaes 0c|C. Dominges 0c|S. Rodrigis 0c|A. Aldassoro 0c|B. Domingez 1c|E. Pedrolla 0t|J. Moralis 0c
48 J. Zeterstrom 0cy|R. Nyambi 2c|M. Clarck 0c|D. Sandersen 1c|D. Murkinn 1c|B. Clarke 0c|L. Traviss 0c|D. Ozo 2c|J. Wardd 0c|C. Moriss 2c|S. Smodics 0c|J. Vikers 0c|S. Langaas 0cy|C. Forsythe 0c|A. Mowat 0c|O. Frawlo 0c|R. Brewstar 2c|P. Agiemang 2c
49 V. Kovachevic 0c|K. Fischer 0c|H. Darlin 0c|J. Cordobba 2c|B. Chrisine 1c|P. Matsson 0cy|K. McClean 0c|A. Ben Slimani 1t|A. Ahmett 2c|M. Tourey 2c|O. Swartau 0cy|D. Grimshore 0c|R. McConvile 0c|D. Yongwah 2c|S. Feild 0c|M. Topich 0c|A. Musabba 2c|M. Kvistgarden 0cy
50 R. Vitec 0cy|C. Britain 1c|A. Jonez 0c|A. Mallanda 2c|N. Borjes 1c|A. Moris 0c|S. Berhalt 0c|R. McGreey 0c|A. Cozier-Dubery 2d|T. Conwey 0c|J. Sarmento 1t|S. Brin 0c|L. Aylin 0u|M. Arfstan 0cy|C. Baron 0c|R. Pukstaz 0c|L. Castledean 0t|D. Strelek 0c
51 M. Coopar 0c|F. Serikki 2c|J. Tangangga 2c|M. McGuinnes 0c|H. Burows 0c|O. Arblasta 0c|S. Pecke 0c|H. Choudry 1u|T. Chongg 1u|P. Bamforth 0cy|T. Cambell 2c|A. Daviss 0c|L. Kitchin 0c|R. Norington-Davies 0c|K. Philips 2c|J. Rothwel 0c|J. Ayyew 2c|T. Canon 0c
52 N. Trot 1c|P. Ngg 1c|W. Fishe 0c|C. Chamberz 0c|J. Baggan 0c|R. Colwil 0c|A. Robertsan 0c|D. Turnbul 0c|O. Taner 0c|Y. Salek 1c|C. Wilock 2c|H. Tyrar 0c|G. Oshow 2c|C. Scanlan 0c|K. Bielick 0c|J. Colwel 0c|I. Davis 2c|C. Robinsan 2c
53 L. Vigoroux 0c|J. Keye 0c|B. Cabangu 2c|C. Burges 0cy|J. Timon 0c|G. Franko 0c|M. Stamenich 0c|M. Widel 0cy|R. Ronaldu 1c|Z. Vipotnic 0c|J. Eomm 1t|A. Fischar 0c|S. Welch 0c|T. Parenti 1c|J. Fultan 0c|S. Eustakio 0c|J. Munga 2c|A. Iddah 2c
54 V. Johansen 0cy|J. Chamadeu 2c|B. Wilmott 0c|B. Gibsen 0c|A. Creswel 0c|E. Galbrait 0c|B. Lawall 2c|T. Riggo 0c|M. Manhof 2c|R. Bozenic 0c|J. Baye 1t|J. Grifiths 0c|M. Taloverov 0c|E. Bocatt 1c|B. Peerson 0cy|J. McGlin 0cy|A. Ampa 2c|S. Galager 0c
55 J. Butlend 0c|L. Coyel 0c|J. Eagan 0c|C. Huges 0c|R. Gyles 0c|R. Slatar 0c|H. Moritta 1c|M. Crook 0c|M. Beloumi 1t|O. McBurny 0u|J. Gelhart 0cy|D. Philipps 2c|S. Ajay 2c|M. Targit 0c|E. Mataso 2c|K. Dowel 0c|S. Tomas 1t|M. Choe 2c
56 C. Rushwerth 0c|M. van Ewick 1c|B. Tomass 0c|A. Amendah 2c|J. Da Silvah 0c|J. Rudony 0c|M. Grymes 0c|V. Torpe 0cy|T. Sakamotto 1c|H. Write 2c|E. Mason-Clarke 2d|O. Dovinn 0cy|E. Pinnok 2c|J. Bidwel 0c|F. Onyekka 2c|G. Hammer 1c|L. Chaouna 2c|E. Sims 2c
57 B. Tothe 0c|R. Alebiosoo 2c|H. Cartar 0c|S. McLoghlin 0c|H. Pickerin 0c|T. Cantwel 0cy|S. Morsi 1c|M. Baraji 2c|R. Morishitta 1c|A. Gudjonsen 0cy|A. Kargbow 2c|A. Peers 0c|S. Wartton 0c|Y. Ribero 0c|K. Montgomry 0c|J. Garret 0c|D. Afolayen 2c|Y. Ohashy 1t
58 D. Iverson 0cy|P. Valentyn 0c|J. Story 0c|L. Gibsan 1c|T. Smal 2c|A. McCan 0c|J. Tomson 0c|A. Devin 0c|C. Langg 0c|J. Eraby 1c|D. Burgzorgh 2c|L. Nichols 0c|L. Lindsey 0cy|A. Vukcevich 0c|G. Dochertey 0c|A. Morran 0c|B. Pots 0cy|J. Keny 0c
59 F. Ravalia 0c|J. Engakia 2c|M. Polock 0c|K. Kebben 2c|M. Bolla 2c|H. Kiprianou 0c|E. Kayembi 2c|E. Bovve 0c|O. Mama 1t|L. Kierumgard 0cy|R. Vatta 0c|D. Bakman 0c|S. Coulibali 2c|J. Zemurah 2c|M. Payerro 0c|K. Diata 2c|K. Baa 2c|M. Antonyo 2c
60 S. Westerfeld 0cy|J. Gabilonda 0c|A. Tachy 0c|R. Pereyra 0c|S. Escuderro 0c|A. Hererra 0c|P. Ademmo 2c|R. Diezz 0c|M. Cuenka 0c|E. Espiao 0c|P. Sanz 0t|A. Penya 0c|D. Gonzalo 0c|R. Iranso 0c|Y. Saido 2c|L. Terer 0c|J. Hardi 0c|J. Delgada 0c
61 R. Yanyez 0c|G. Rossas 0c|P. Vazques 0c|J. Saens 0c|P. Garziya 0c|A. Coredera 0c|H. Guilamon 0c|C. Gelabart 0c|G. Camposs 0c|J. Oterro 2c|K. de la Fuentes 1t|E. Aranna 0c|E. Gularti 0c|D. Sanchas 0c|M. Loom 2c|N. Martinz 0c|N. Iosifof 0c|A. Cassas 0c
62 A. Herero 0c|C. Pugga 0c|A. Pastore 0c|F. Calerro 0c|J. Salinnas 0c|D. Lorenso 0c|J. Kajuste 2c|C. Dottor 0c|D. Larubia 0c|A. Chupette 0c|J. Munyos 0c|C. Lopetz 0c|E. Galileya 0c|A. Aznoo 1t|I. Merrino 0c|P. Martinas 0c|H. Haitamm 1t|A. Ninno 0c
63 J. Carro 0c|M. Parke 1c|A. Suarrez 0c|J. Hertzog 0c|E. Clementi 0c|K. Rodriges 0c|E. Loyodice 0c|M. Fusta 0c|V. Rosada 0c|J. Betankor 0c|J. Jessay 2c|A. Suares 0c|N. Opokku 2c|A. Rodriguiz 0c|S. Ruize 0c|I. Jaimme 0c|T. Miyashira 1c|S. Ramires 0c
64 D. Martine 0c|D. Rodrigues 0c|J. Leonn 0c|A. Landasuri 2c|R. Jureskin 0c|N. Gilh 0c|M. Piton 0c|J. Alvaris 0c|V. Morenno 0c|E. Galego 0c|N. Lopezz 0c|G. De Vuist 0c|J. Morena 0c|M. Mateo 0c|J. Sanchas 0c|F. Fabricyo 1c|C. Gomiss 2c|G. Ranoss 1c
65 D. Gille 0c|G. Gocholeishvilli 0c|B. Kovachevich 0c|J. Kastro 0c|C. Gutieres 0c|J. Orelana 0c|M. Douay 2c|A. Mouefek 1t|J. Ontiveross 0c|A. Garcia-Pascal 0c|I. Tabatadse 0c|J. Eskieta 0c|S. Aribas 0c|K. Toibibu 2c|D. Rodrigez 0c|J. de la Rossa 0c|A. Cordera 0c|U. Izetta 0c
66 A. Florez 0c|P. Casadesuz 0c|M. Lamma 0c|B. Gimberg 0cy|D. Pampinn 0c|P. Alemany 0c|G. Gumbaw 0c|R. Alcaras 0c|S. Rodellas 0c|J. Pasqual 0c|J. Arnais 0c|R. Lizoayn 0c|D. Hormiga 0c|B. Dialo 2c|M. Gambinn 0c|K. Bambah 2c|O. Emecka 2c|A. Marquez 0c
67 J. Magunagoitya 0c|S. Cuberro 0c|P. Nolaskoayn 0c|A. Arbila 0c|I. Garcia-Albenis 0c|L. Olaetchea 0c|S. Alvaris 0c|I. Gile 0c|J. Magunaselaia 0c|J. Bautiste 0c|A. Arez 0t|L. Lopass 0c|U. Elgezaball 0c|J. Bernatt 0c|A. Madariagga 0c|A. Garridoh 0c|P. Pejinyo 0c|J. Marton 0c
68 G. Gazaniga 0c|G. Molinna 0c|Q. Fornoz 0c|M. Jetei 2c|S. Ruis 0c|O. Sielvah 0c|J. Suarres 0c|L. Redondoh 0c|D. Colado 0c|S. Enrik 0c|D. Aurelyo 1c|A. Kilane 0c|Y. Kembow 2c|I. Rodriguis 0c|A. Gorostidy 0c|P. Pascoo 0c|R. Tresako 0c|A. Juares 0c
69 A. Fernandoz 0c|M. Lunah 0c|R. Elie 1c|J. Pulidoh 0c|A. Munjos 0c|S. Arribaz 0c|M. Vezga 0c|G. Guedez 0c|A. Embarbah 0c|L. Baptistau 1c|N. Melamet 0c|F. Martines 0c|F. Boninni 0c|L. Lello 0c|S. Jodzic 0c|J. Munyozz 0c|J. Morcilo 0c|T. Thaliss 1c
70 A. Acevez 0c|I. Aleho 0c|D. Torrez 0c|P. Tomeyo 0c|G. Buenoh 0c|J. Ponsow 0cy|S. Jurich 0c|L. Chacone 0c|Y. Cabanzonn 0c|J. Latassa 0c|K. de Roy 0cy|D. Martinn 0c|M. Rubyo 0c|C. Clerck 0c|A. Balboah 2c|R. Itoh 1t|V. Barberra 0c|A. Arnoo 0c
71 I. Alvaros 0c|C. Albarann 0c|A. Martinz 0c|R. Alvez 1c|D. Tasendi 0c|I. Ruise 0c|Y. Diarrah 2c|T. Zidan 0t|C. Caracedo 0c|D. Perkan 0c|K. Medinna 0c|G. Fernandas 1c|N. Montey 1c|E. Munjos 0c|D. Caseres 0c|A. Gailan 1t|A. Adilsen 2c|I. Sans 0c
`;
const HAIR = 'ctudb', BLOND = '#d0a663';
/** By club: { name, look: { skin, hair, hairColour } } for every place in the squad. */
const read = (lists) => Object.fromEntries(lists.trim().split('\n').map((line) => {
  const [, id, rest] = line.match(/^(\d+) (.*)$/);
  const list = rest.split('|');
  for (const [i, j] of [[1, 4], [8, 10]]) [list[i], list[j]] = [list[j], list[i]]; // on the pitch the left side comes first
  return [id, list.map((s) => {
    const [, name, skin, hair, fair] = s.match(/^(.*) (\d)([a-z])(y?)$/);
    return { name, look: { skin: Number(skin), hair: HAIR.indexOf(hair), ...(fair && { hairColour: BLOND }) } };
  })];
}));
const PEOPLE = read(LISTS);
export const peopleOf = (club) => PEOPLE[club] || null;
let before = null;
/** The same, as it was in careers begun before the squads were brought up to date. */
export const peopleBefore = (club) => (before ||= read(BEFORE))[club] || null;
/** How people in a career look who are somebody: by their id. */
export const FACES = new Map();
export const lookFor = (club, squad) => (squad >= 100 ? FACES.get(squad) : PEOPLE[club]?.[squad]?.look);
