// Comprehensive Indian Medicine Database
// 500+ medicines commonly prescribed in Indian outpatient clinics

const m = (name, genericName, brandNames, category, strength, forms, dosage, frequency, duration, instructions, pregnancyCategory) => ({
  name, genericName, brandNames, category, strength, forms,
  defaultDosage: dosage, defaultFrequency: frequency, defaultDuration: duration,
  instructions, pregnancyCategory
});

const MEDICINES = [
  // ═══════════════════════════════════════
  // ANALGESICS
  // ═══════════════════════════════════════
  m('Paracetamol 500mg','Paracetamol',['Crocin','Dolo','Calpol'],'analgesic','500mg',['tablet'],'1 tablet','Twice daily','5 days','Take after food','B'),
  m('Paracetamol 650mg','Paracetamol',['Dolo 650','Calpol 650'],'analgesic','650mg',['tablet'],'1 tablet','Thrice daily','3 days','Take after food','B'),
  m('Paracetamol 1000mg','Paracetamol',['Crocin Advance'],'analgesic','1000mg',['tablet'],'1 tablet','Twice daily','3 days','Take after food','B'),
  m('Tramadol 50mg','Tramadol',['Ultracet','Contramal'],'analgesic','50mg',['capsule'],'1 capsule','Twice daily','5 days','Take after food. May cause drowsiness','C'),
  m('Tramadol+Paracetamol','Tramadol+Paracetamol',['Ultracet','Domadol Plus'],'analgesic','37.5mg+325mg',['tablet'],'1 tablet','Twice daily','5 days','Take after food. May cause drowsiness','C'),
  m('Tapentadol 50mg','Tapentadol',['Nucynta','Tapal'],'analgesic','50mg',['tablet'],'1 tablet','Twice daily','3 days','Take after food. May cause drowsiness','C'),
  m('Paracetamol Syrup','Paracetamol',['Crocin DS','Calpol'],'analgesic','250mg/5ml',['syrup'],'5 ml','Thrice daily','3 days','Shake well before use','B'),
  m('Paracetamol Drops','Paracetamol',['Crocin Drops','Calpol Drops'],'analgesic','100mg/ml',['drops'],'0.6 ml','Thrice daily','3 days','Dose based on weight','B'),
  m('Mefenamic Acid 250mg','Mefenamic Acid',['Meftal','Ponstan'],'analgesic','250mg',['tablet'],'1 tablet','Thrice daily','3 days','Take after food','C'),
  m('Mefenamic Acid 500mg','Mefenamic Acid',['Meftal Forte'],'analgesic','500mg',['tablet'],'1 tablet','Twice daily','3 days','Take after food','C'),

  // ═══════════════════════════════════════
  // NSAIDs
  // ═══════════════════════════════════════
  m('Ibuprofen 400mg','Ibuprofen',['Brufen','Ibugesic'],'nsaid','400mg',['tablet'],'1 tablet','Thrice daily','5 days','Take after food','C'),
  m('Ibuprofen 200mg','Ibuprofen',['Brufen','Ibugesic'],'nsaid','200mg',['tablet'],'1 tablet','Thrice daily','5 days','Take after food','B'),
  m('Diclofenac 50mg','Diclofenac',['Voveran','Voltaren'],'nsaid','50mg',['tablet'],'1 tablet','Twice daily','5 days','Take after food','C'),
  m('Diclofenac SR 100mg','Diclofenac',['Voveran SR'],'nsaid','100mg',['tablet'],'1 tablet','Once daily','5 days','Take after food','C'),
  m('Aceclofenac 100mg','Aceclofenac',['Hifenac','Zerodol'],'nsaid','100mg',['tablet'],'1 tablet','Twice daily','5 days','Take after food','C'),
  m('Aceclofenac+Paracetamol','Aceclofenac+Paracetamol',['Hifenac-P','Zerodol-P'],'nsaid','100mg+325mg',['tablet'],'1 tablet','Twice daily','5 days','Take after food','C'),
  m('Aceclofenac+Paracetamol+Serratiopeptidase','Aceclofenac+Paracetamol+Serratiopeptidase',['Hifenac-SP','Zerodol-SP'],'nsaid','100mg+325mg+15mg',['tablet'],'1 tablet','Twice daily','5 days','Take after food','C'),
  m('Naproxen 250mg','Naproxen',['Naprosyn','Xenobid'],'nsaid','250mg',['tablet'],'1 tablet','Twice daily','5 days','Take after food','C'),
  m('Naproxen 500mg','Naproxen',['Naprosyn'],'nsaid','500mg',['tablet'],'1 tablet','Twice daily','5 days','Take after food','C'),
  m('Piroxicam 20mg','Piroxicam',['Dolonex','Pirox'],'nsaid','20mg',['capsule'],'1 capsule','Once daily','5 days','Take after food','C'),
  m('Etoricoxib 60mg','Etoricoxib',['Nucoxia','Etody'],'nsaid','60mg',['tablet'],'1 tablet','Once daily','5 days','Take after food','C'),
  m('Etoricoxib 90mg','Etoricoxib',['Nucoxia 90'],'nsaid','90mg',['tablet'],'1 tablet','Once daily','5 days','Take after food','C'),
  m('Etoricoxib 120mg','Etoricoxib',['Nucoxia 120'],'nsaid','120mg',['tablet'],'1 tablet','Once daily','3 days','Take after food','C'),
  m('Ketorolac 10mg','Ketorolac',['Ketanov','Ketorol'],'nsaid','10mg',['tablet'],'1 tablet','Thrice daily','3 days','Short-term use only. Take after food','C'),
  m('Celecoxib 200mg','Celecoxib',['Celebrex','Cobix'],'nsaid','200mg',['capsule'],'1 capsule','Once daily','5 days','Take after food','C'),
  m('Nimesulide 100mg','Nimesulide',['Nimulid','Nice'],'nsaid','100mg',['tablet'],'1 tablet','Twice daily','3 days','Take after food. Avoid in liver disease','C'),
  m('Indomethacin 25mg','Indomethacin',['Indocap','Indocin'],'nsaid','25mg',['capsule'],'1 capsule','Thrice daily','5 days','Take after food','C'),
  m('Flurbiprofen 100mg','Flurbiprofen',['Froben'],'nsaid','100mg',['tablet'],'1 tablet','Twice daily','5 days','Take after food','C'),
  m('Dexibuprofen 400mg','Dexibuprofen',['Dexibru'],'nsaid','400mg',['tablet'],'1 tablet','Thrice daily','5 days','Take after food','C'),

  // ═══════════════════════════════════════
  // ANTIBIOTICS
  // ═══════════════════════════════════════
  m('Amoxicillin 250mg','Amoxicillin',['Amoxil','Novamox'],'antibiotic','250mg',['capsule'],'1 capsule','Thrice daily','5 days','Take after food','B'),
  m('Amoxicillin 500mg','Amoxicillin',['Amoxil','Novamox','Mox'],'antibiotic','500mg',['capsule'],'1 capsule','Thrice daily','5 days','Take after food','B'),
  m('Amoxicillin+Clavulanate 625mg','Amoxicillin+Clavulanate',['Augmentin','Moxclav'],'antibiotic','500mg+125mg',['tablet'],'1 tablet','Twice daily','5 days','Take after food','B'),
  m('Amoxicillin+Clavulanate 1000mg','Amoxicillin+Clavulanate',['Augmentin 1g'],'antibiotic','875mg+125mg',['tablet'],'1 tablet','Twice daily','7 days','Take after food','B'),
  m('Azithromycin 250mg','Azithromycin',['Azithral','Zithromax'],'antibiotic','250mg',['tablet'],'1 tablet','Once daily','3 days','Take 1 hour before or 2 hours after food','B'),
  m('Azithromycin 500mg','Azithromycin',['Azithral 500','Zithromax'],'antibiotic','500mg',['tablet'],'1 tablet','Once daily','3 days','Take 1 hour before or 2 hours after food','B'),
  m('Ciprofloxacin 250mg','Ciprofloxacin',['Ciplox','Cifran'],'antibiotic','250mg',['tablet'],'1 tablet','Twice daily','5 days','Take after food. Avoid dairy','C'),
  m('Ciprofloxacin 500mg','Ciprofloxacin',['Ciplox 500','Cifran'],'antibiotic','500mg',['tablet'],'1 tablet','Twice daily','5 days','Take after food. Avoid dairy','C'),
  m('Levofloxacin 500mg','Levofloxacin',['Levomac','Tavanic'],'antibiotic','500mg',['tablet'],'1 tablet','Once daily','5 days','Take after food','C'),
  m('Levofloxacin 750mg','Levofloxacin',['Levomac 750'],'antibiotic','750mg',['tablet'],'1 tablet','Once daily','5 days','Take after food','C'),
  m('Metronidazole 200mg','Metronidazole',['Flagyl','Metrogyl'],'antibiotic','200mg',['tablet'],'1 tablet','Thrice daily','5 days','Take after food. Avoid alcohol','B'),
  m('Metronidazole 400mg','Metronidazole',['Flagyl 400','Metrogyl'],'antibiotic','400mg',['tablet'],'1 tablet','Thrice daily','5 days','Take after food. Avoid alcohol','B'),
  m('Doxycycline 100mg','Doxycycline',['Doxy-1','Doxt'],'antibiotic','100mg',['capsule'],'1 capsule','Twice daily','7 days','Take after food. Avoid lying down 30 min','D'),
  m('Cephalexin 250mg','Cephalexin',['Sporidex','Keflex'],'antibiotic','250mg',['capsule'],'1 capsule','Thrice daily','5 days','Take after food','B'),
  m('Cephalexin 500mg','Cephalexin',['Sporidex','Keflex'],'antibiotic','500mg',['capsule'],'1 capsule','Thrice daily','5 days','Take after food','B'),
  m('Cefixime 200mg','Cefixime',['Taxim-O','Zifi'],'antibiotic','200mg',['tablet'],'1 tablet','Twice daily','5 days','Take after food','B'),
  m('Cefixime 400mg','Cefixime',['Taxim-O 400'],'antibiotic','400mg',['tablet'],'1 tablet','Once daily','5 days','Take after food','B'),
  m('Cefpodoxime 100mg','Cefpodoxime',['Cepodem','Cefpo'],'antibiotic','100mg',['tablet'],'1 tablet','Twice daily','5 days','Take after food','B'),
  m('Cefpodoxime 200mg','Cefpodoxime',['Cepodem 200'],'antibiotic','200mg',['tablet'],'1 tablet','Twice daily','5 days','Take after food','B'),
  m('Cefuroxime 250mg','Cefuroxime',['Ceftum','Zinacef'],'antibiotic','250mg',['tablet'],'1 tablet','Twice daily','5 days','Take after food','B'),
  m('Cefuroxime 500mg','Cefuroxime',['Ceftum 500'],'antibiotic','500mg',['tablet'],'1 tablet','Twice daily','5 days','Take after food','B'),
  m('Clindamycin 300mg','Clindamycin',['Dalacin C','Clindac'],'antibiotic','300mg',['capsule'],'1 capsule','Thrice daily','5 days','Take after food','B'),
  m('Ofloxacin 200mg','Ofloxacin',['Oflox','Zanocin'],'antibiotic','200mg',['tablet'],'1 tablet','Twice daily','5 days','Take after food','C'),
  m('Ofloxacin 400mg','Ofloxacin',['Oflox 400'],'antibiotic','400mg',['tablet'],'1 tablet','Twice daily','5 days','Take after food','C'),
  m('Ofloxacin+Ornidazole','Ofloxacin+Ornidazole',['O2','Oflomac-OZ'],'antibiotic','200mg+500mg',['tablet'],'1 tablet','Twice daily','5 days','Take after food','C'),
  m('Norfloxacin 400mg','Norfloxacin',['Norflox','Uroflox'],'antibiotic','400mg',['tablet'],'1 tablet','Twice daily','5 days','Take on empty stomach','C'),
  m('Norfloxacin+Tinidazole','Norfloxacin+Tinidazole',['Norflox-TZ'],'antibiotic','400mg+600mg',['tablet'],'1 tablet','Twice daily','5 days','Take after food','C'),
  m('Cotrimoxazole DS','Sulfamethoxazole+Trimethoprim',['Bactrim DS','Septran DS'],'antibiotic','800mg+160mg',['tablet'],'1 tablet','Twice daily','5 days','Take after food','C'),
  m('Nitrofurantoin 100mg','Nitrofurantoin',['Furadantin','Urimax'],'antibiotic','100mg',['capsule'],'1 capsule','Twice daily','5 days','Take after food','B'),
  m('Linezolid 600mg','Linezolid',['Lizolid','Linox'],'antibiotic','600mg',['tablet'],'1 tablet','Twice daily','7 days','Take with or without food','C'),
  m('Clarithromycin 250mg','Clarithromycin',['Claribid','Klaricid'],'antibiotic','250mg',['tablet'],'1 tablet','Twice daily','7 days','Take with food','C'),
  m('Clarithromycin 500mg','Clarithromycin',['Claribid 500'],'antibiotic','500mg',['tablet'],'1 tablet','Twice daily','7 days','Take with food','C'),
  m('Erythromycin 250mg','Erythromycin',['Erythrocin','Althrocin'],'antibiotic','250mg',['tablet'],'1 tablet','Four times daily','7 days','Take 1 hour before food','B'),
  m('Erythromycin 500mg','Erythromycin',['Erythrocin 500'],'antibiotic','500mg',['tablet'],'1 tablet','Twice daily','7 days','Take 1 hour before food','B'),
  m('Tinidazole 500mg','Tinidazole',['Fasigyn','Tiniba'],'antibiotic','500mg',['tablet'],'2 tablets','Once daily','3 days','Take after food','C'),
  m('Ornidazole 500mg','Ornidazole',['Ornof','Dazolic'],'antibiotic','500mg',['tablet'],'1 tablet','Twice daily','5 days','Take after food','C'),
  m('Rifaximin 200mg','Rifaximin',['Rifagut','Rcifax'],'antibiotic','200mg',['tablet'],'1 tablet','Thrice daily','3 days','Take with or without food','C'),
  m('Ceftriaxone 1g','Ceftriaxone',['Monocef','Ceftri'],'antibiotic','1g',['injection'],'1g IV/IM','Once daily','5 days','Inject slowly','B'),
  m('Amikacin 500mg','Amikacin',['Amicin','Mikacin'],'antibiotic','500mg',['injection'],'500mg IM/IV','Twice daily','5 days','Monitor renal function','D'),

  // ═══════════════════════════════════════
  // ANTACID / PPI
  // ═══════════════════════════════════════
  m('Omeprazole 20mg','Omeprazole',['Omez','Ocid'],'antacid_ppi','20mg',['capsule'],'1 capsule','Once daily','14 days','Take before food in morning','C'),
  m('Pantoprazole 40mg','Pantoprazole',['Pan 40','Pantocid'],'antacid_ppi','40mg',['tablet'],'1 tablet','Once daily','14 days','Take before food in morning','B'),
  m('Rabeprazole 20mg','Rabeprazole',['Razo','Rablet'],'antacid_ppi','20mg',['tablet'],'1 tablet','Once daily','14 days','Take before food in morning','B'),
  m('Esomeprazole 40mg','Esomeprazole',['Nexpro','Sompraz'],'antacid_ppi','40mg',['tablet'],'1 tablet','Once daily','14 days','Take before food','C'),
  m('Lansoprazole 30mg','Lansoprazole',['Lanzol','Lanzo'],'antacid_ppi','30mg',['capsule'],'1 capsule','Once daily','14 days','Take before food','B'),
  m('Ranitidine 150mg','Ranitidine',['Rantac','Zinetac'],'antacid_ppi','150mg',['tablet'],'1 tablet','Twice daily','14 days','Take before food','B'),
  m('Famotidine 20mg','Famotidine',['Famocid','Topcid'],'antacid_ppi','20mg',['tablet'],'1 tablet','Twice daily','14 days','Take before food','B'),
  m('Sucralfate 1g','Sucralfate',['Sucral','Sucrafil'],'antacid_ppi','1g',['tablet'],'1 tablet','Four times daily','14 days','Take 1 hour before food','B'),
  m('Pantoprazole+Domperidone','Pantoprazole+Domperidone',['Pan-D','Pantocid-D'],'antacid_ppi','40mg+30mg',['capsule'],'1 capsule','Once daily','14 days','Take before food in morning','B'),
  m('Rabeprazole+Domperidone','Rabeprazole+Domperidone',['Razo-D','Rablet-D'],'antacid_ppi','20mg+30mg',['capsule'],'1 capsule','Once daily','14 days','Take before food in morning','B'),
  m('Esomeprazole+Domperidone','Esomeprazole+Domperidone',['Nexpro-RD'],'antacid_ppi','40mg+30mg',['capsule'],'1 capsule','Once daily','14 days','Take before food','B'),
  m('Aluminium Hydroxide+Magnesium Hydroxide','Antacid Gel',['Digene','Gelusil'],'antacid_ppi','',['syrup','tablet'],'2 tsp / 2 tablets','Thrice daily','7 days','Take after food','A'),

  // ═══════════════════════════════════════
  // ANTIHISTAMINES
  // ═══════════════════════════════════════
  m('Cetirizine 10mg','Cetirizine',['Cetzine','Alerid'],'antihistamine','10mg',['tablet'],'1 tablet','Once daily','5 days','May cause drowsiness','B'),
  m('Levocetirizine 5mg','Levocetirizine',['Xyzal','Levocet'],'antihistamine','5mg',['tablet'],'1 tablet','Once daily','5 days','Take at bedtime','B'),
  m('Fexofenadine 120mg','Fexofenadine',['Allegra','Fexova'],'antihistamine','120mg',['tablet'],'1 tablet','Once daily','5 days','Non-drowsy','C'),
  m('Fexofenadine 180mg','Fexofenadine',['Allegra 180'],'antihistamine','180mg',['tablet'],'1 tablet','Once daily','5 days','Non-drowsy','C'),
  m('Loratadine 10mg','Loratadine',['Lorfast','Claritin'],'antihistamine','10mg',['tablet'],'1 tablet','Once daily','5 days','Non-drowsy','B'),
  m('Desloratadine 5mg','Desloratadine',['Deslor','Aerius'],'antihistamine','5mg',['tablet'],'1 tablet','Once daily','5 days','Non-drowsy','C'),
  m('Chlorpheniramine 4mg','Chlorpheniramine',['Piriton','Avil'],'antihistamine','4mg',['tablet'],'1 tablet','Thrice daily','5 days','May cause drowsiness','B'),
  m('Hydroxyzine 25mg','Hydroxyzine',['Atarax'],'antihistamine','25mg',['tablet'],'1 tablet','Twice daily','7 days','Causes drowsiness','C'),
  m('Montelukast 10mg','Montelukast',['Montair','Singulair'],'antihistamine','10mg',['tablet'],'1 tablet','Once daily at bedtime','30 days','Take at bedtime','B'),
  m('Montelukast+Levocetirizine','Montelukast+Levocetirizine',['Montair-LC'],'antihistamine','10mg+5mg',['tablet'],'1 tablet','Once daily at bedtime','14 days','Take at bedtime','B'),
  m('Cetirizine+Phenylephrine+Paracetamol','Cetirizine+Phenylephrine+Paracetamol',['Okacet Cold','Cetzine Cold'],'antihistamine','5mg+10mg+325mg',['tablet'],'1 tablet','Twice daily','3 days','Take after food','C'),
  m('Bilastine 20mg','Bilastine',['Bilazine'],'antihistamine','20mg',['tablet'],'1 tablet','Once daily','5 days','Non-drowsy','C'),
  m('Ebastine 10mg','Ebastine',['Ebast'],'antihistamine','10mg',['tablet'],'1 tablet','Once daily','5 days','Non-drowsy','C'),
  m('Promethazine 25mg','Promethazine',['Phenergan'],'antihistamine','25mg',['tablet'],'1 tablet','At bedtime','3 days','Causes drowsiness','C'),

  // ═══════════════════════════════════════
  // ANTIDIABETICS
  // ═══════════════════════════════════════
  m('Metformin 500mg','Metformin',['Glycomet','Glucophage'],'antidiabetic','500mg',['tablet'],'1 tablet','Twice daily','Ongoing','Take with food','B'),
  m('Metformin 850mg','Metformin',['Glycomet 850'],'antidiabetic','850mg',['tablet'],'1 tablet','Twice daily','Ongoing','Take with food','B'),
  m('Metformin 1000mg','Metformin',['Glycomet 1g'],'antidiabetic','1000mg',['tablet'],'1 tablet','Twice daily','Ongoing','Take with food','B'),
  m('Metformin SR 500mg','Metformin SR',['Glycomet SR','Gluconorm SR'],'antidiabetic','500mg',['tablet'],'1 tablet','Once daily','Ongoing','Take with dinner','B'),
  m('Metformin SR 1000mg','Metformin SR',['Glycomet SR 1g'],'antidiabetic','1000mg',['tablet'],'1 tablet','Once daily','Ongoing','Take with dinner','B'),
  m('Glimepiride 1mg','Glimepiride',['Amaryl','Glimisave'],'antidiabetic','1mg',['tablet'],'1 tablet','Once daily','Ongoing','Take before breakfast','C'),
  m('Glimepiride 2mg','Glimepiride',['Amaryl 2'],'antidiabetic','2mg',['tablet'],'1 tablet','Once daily','Ongoing','Take before breakfast','C'),
  m('Glimepiride 4mg','Glimepiride',['Amaryl 4'],'antidiabetic','4mg',['tablet'],'1 tablet','Once daily','Ongoing','Take before breakfast','C'),
  m('Glipizide 5mg','Glipizide',['Glucotrol','Glynase'],'antidiabetic','5mg',['tablet'],'1 tablet','Twice daily','Ongoing','Take 30 min before food','C'),
  m('Gliclazide 40mg','Gliclazide',['Diamicron','Glizid'],'antidiabetic','40mg',['tablet'],'1 tablet','Twice daily','Ongoing','Take before food','C'),
  m('Gliclazide MR 60mg','Gliclazide MR',['Diamicron MR'],'antidiabetic','60mg',['tablet'],'1 tablet','Once daily','Ongoing','Take before breakfast','C'),
  m('Sitagliptin 100mg','Sitagliptin',['Januvia','Istavel'],'antidiabetic','100mg',['tablet'],'1 tablet','Once daily','Ongoing','Take with or without food','B'),
  m('Vildagliptin 50mg','Vildagliptin',['Galvus','Jalra'],'antidiabetic','50mg',['tablet'],'1 tablet','Twice daily','Ongoing','Take with or without food','B'),
  m('Pioglitazone 15mg','Pioglitazone',['Pioz','Actos'],'antidiabetic','15mg',['tablet'],'1 tablet','Once daily','Ongoing','Take with or without food','C'),
  m('Voglibose 0.2mg','Voglibose',['Volix','Ppg'],'antidiabetic','0.2mg',['tablet'],'1 tablet','Thrice daily','Ongoing','Take with first bite of food','C'),
  m('Voglibose 0.3mg','Voglibose',['Volix 0.3'],'antidiabetic','0.3mg',['tablet'],'1 tablet','Thrice daily','Ongoing','Take with first bite of food','C'),
  m('Empagliflozin 10mg','Empagliflozin',['Jardiance'],'antidiabetic','10mg',['tablet'],'1 tablet','Once daily','Ongoing','Take in morning','C'),
  m('Empagliflozin 25mg','Empagliflozin',['Jardiance 25'],'antidiabetic','25mg',['tablet'],'1 tablet','Once daily','Ongoing','Take in morning','C'),
  m('Dapagliflozin 10mg','Dapagliflozin',['Forxiga','Oxra'],'antidiabetic','10mg',['tablet'],'1 tablet','Once daily','Ongoing','Take in morning','C'),
  m('Teneligliptin 20mg','Teneligliptin',['Tenli','Tenepod'],'antidiabetic','20mg',['tablet'],'1 tablet','Once daily','Ongoing','Take with or without food','C'),
  m('Metformin+Glimepiride 500/1mg','Metformin+Glimepiride',['Glycomet-GP1'],'antidiabetic','500mg+1mg',['tablet'],'1 tablet','Once daily','Ongoing','Take before food','C'),
  m('Metformin+Glimepiride 500/2mg','Metformin+Glimepiride',['Glycomet-GP2'],'antidiabetic','500mg+2mg',['tablet'],'1 tablet','Once daily','Ongoing','Take before food','C'),
  m('Metformin+Sitagliptin','Metformin+Sitagliptin',['Janumet'],'antidiabetic','500mg+50mg',['tablet'],'1 tablet','Twice daily','Ongoing','Take with food','B'),
  m('Metformin+Vildagliptin','Metformin+Vildagliptin',['Galvumet','Vysov-M'],'antidiabetic','500mg+50mg',['tablet'],'1 tablet','Twice daily','Ongoing','Take with food','B'),
  m('Insulin Glargine','Insulin Glargine',['Lantus','Basalog'],'antidiabetic','100 IU/ml',['injection'],'As directed','Once daily','Ongoing','Inject subcutaneously','C'),
  m('Insulin Aspart','Insulin Aspart',['NovoRapid','Fiasp'],'antidiabetic','100 IU/ml',['injection'],'As directed','Thrice daily','Ongoing','Inject before meals','B'),

  // ═══════════════════════════════════════
  // ANTIHYPERTENSIVES
  // ═══════════════════════════════════════
  m('Amlodipine 2.5mg','Amlodipine',['Amlopress','Stamlo'],'antihypertensive','2.5mg',['tablet'],'1 tablet','Once daily','Ongoing','Take at same time daily','C'),
  m('Amlodipine 5mg','Amlodipine',['Amlopress','Stamlo'],'antihypertensive','5mg',['tablet'],'1 tablet','Once daily','Ongoing','Take at same time daily','C'),
  m('Amlodipine 10mg','Amlodipine',['Amlopress 10'],'antihypertensive','10mg',['tablet'],'1 tablet','Once daily','Ongoing','Take at same time daily','C'),
  m('Telmisartan 20mg','Telmisartan',['Telma','Telsartan'],'antihypertensive','20mg',['tablet'],'1 tablet','Once daily','Ongoing','Take at same time daily','D'),
  m('Telmisartan 40mg','Telmisartan',['Telma 40'],'antihypertensive','40mg',['tablet'],'1 tablet','Once daily','Ongoing','Take at same time daily','D'),
  m('Telmisartan 80mg','Telmisartan',['Telma 80'],'antihypertensive','80mg',['tablet'],'1 tablet','Once daily','Ongoing','Take at same time daily','D'),
  m('Losartan 25mg','Losartan',['Losar','Cozaar'],'antihypertensive','25mg',['tablet'],'1 tablet','Once daily','Ongoing','Take at same time daily','D'),
  m('Losartan 50mg','Losartan',['Losar 50','Cozaar'],'antihypertensive','50mg',['tablet'],'1 tablet','Once daily','Ongoing','Take at same time daily','D'),
  m('Enalapril 5mg','Enalapril',['Envas','Enam'],'antihypertensive','5mg',['tablet'],'1 tablet','Once daily','Ongoing','Take at same time daily','D'),
  m('Enalapril 10mg','Enalapril',['Envas 10'],'antihypertensive','10mg',['tablet'],'1 tablet','Once daily','Ongoing','Take at same time daily','D'),
  m('Ramipril 2.5mg','Ramipril',['Cardace','Hopace'],'antihypertensive','2.5mg',['capsule'],'1 capsule','Once daily','Ongoing','Take at same time daily','D'),
  m('Ramipril 5mg','Ramipril',['Cardace 5'],'antihypertensive','5mg',['capsule'],'1 capsule','Once daily','Ongoing','Take at same time daily','D'),
  m('Atenolol 25mg','Atenolol',['Aten','Tenormin'],'antihypertensive','25mg',['tablet'],'1 tablet','Once daily','Ongoing','Take in morning','D'),
  m('Atenolol 50mg','Atenolol',['Aten 50'],'antihypertensive','50mg',['tablet'],'1 tablet','Once daily','Ongoing','Take in morning','D'),
  m('Metoprolol 25mg','Metoprolol',['Betaloc','Met XL'],'antihypertensive','25mg',['tablet'],'1 tablet','Twice daily','Ongoing','Take with food','C'),
  m('Metoprolol 50mg','Metoprolol',['Met XL 50'],'antihypertensive','50mg',['tablet'],'1 tablet','Twice daily','Ongoing','Take with food','C'),
  m('Metoprolol XL 25mg','Metoprolol XL',['Met XL 25'],'antihypertensive','25mg',['tablet'],'1 tablet','Once daily','Ongoing','Take with food','C'),
  m('Metoprolol XL 50mg','Metoprolol XL',['Met XL 50'],'antihypertensive','50mg',['tablet'],'1 tablet','Once daily','Ongoing','Take with food','C'),
  m('Nebivolol 5mg','Nebivolol',['Nebicard','Nodon'],'antihypertensive','5mg',['tablet'],'1 tablet','Once daily','Ongoing','Take at same time daily','C'),
  m('Cilnidipine 10mg','Cilnidipine',['Cilacar','Cilnidip'],'antihypertensive','10mg',['tablet'],'1 tablet','Once daily','Ongoing','Take after food','C'),
  m('Olmesartan 20mg','Olmesartan',['Olmetor','Olmezest'],'antihypertensive','20mg',['tablet'],'1 tablet','Once daily','Ongoing','Take at same time daily','D'),
  m('Olmesartan 40mg','Olmesartan',['Olmetor 40'],'antihypertensive','40mg',['tablet'],'1 tablet','Once daily','Ongoing','Take at same time daily','D'),
  m('Prazosin 2.5mg','Prazosin',['Minipress','Prazopress'],'antihypertensive','2.5mg',['tablet'],'1 tablet','Twice daily','Ongoing','Take at bedtime initially','C'),
  m('Telmisartan+Amlodipine 40/5','Telmisartan+Amlodipine',['Telma-AM'],'antihypertensive','40mg+5mg',['tablet'],'1 tablet','Once daily','Ongoing','Take at same time daily','D'),
  m('Telmisartan+Amlodipine 80/5','Telmisartan+Amlodipine',['Telma-AM H'],'antihypertensive','80mg+5mg',['tablet'],'1 tablet','Once daily','Ongoing','Take at same time daily','D'),
  m('Losartan+Hydrochlorothiazide','Losartan+HCTZ',['Losar-H','Repace-H'],'antihypertensive','50mg+12.5mg',['tablet'],'1 tablet','Once daily','Ongoing','Take in morning','D'),
  m('Telmisartan+Hydrochlorothiazide','Telmisartan+HCTZ',['Telma-H'],'antihypertensive','40mg+12.5mg',['tablet'],'1 tablet','Once daily','Ongoing','Take in morning','D'),
  m('Amlodipine+Atenolol','Amlodipine+Atenolol',['Amlopress-AT'],'antihypertensive','5mg+50mg',['tablet'],'1 tablet','Once daily','Ongoing','Take in morning','D'),

  // ═══════════════════════════════════════
  // CARDIAC / LIPID-LOWERING
  // ═══════════════════════════════════════
  m('Aspirin 75mg','Aspirin',['Ecosprin','Disprin'],'cardiac','75mg',['tablet'],'1 tablet','Once daily','Ongoing','Take after food','C'),
  m('Aspirin 150mg','Aspirin',['Ecosprin 150'],'cardiac','150mg',['tablet'],'1 tablet','Once daily','Ongoing','Take after food','C'),
  m('Clopidogrel 75mg','Clopidogrel',['Clopilet','Plavix'],'cardiac','75mg',['tablet'],'1 tablet','Once daily','Ongoing','Take at same time daily','B'),
  m('Atorvastatin 10mg','Atorvastatin',['Atorva','Lipitor'],'cardiac','10mg',['tablet'],'1 tablet','Once daily at bedtime','Ongoing','Take at bedtime','X'),
  m('Atorvastatin 20mg','Atorvastatin',['Atorva 20'],'cardiac','20mg',['tablet'],'1 tablet','Once daily at bedtime','Ongoing','Take at bedtime','X'),
  m('Atorvastatin 40mg','Atorvastatin',['Atorva 40'],'cardiac','40mg',['tablet'],'1 tablet','Once daily at bedtime','Ongoing','Take at bedtime','X'),
  m('Rosuvastatin 5mg','Rosuvastatin',['Rosuvas','Crestor'],'cardiac','5mg',['tablet'],'1 tablet','Once daily at bedtime','Ongoing','Take at bedtime','X'),
  m('Rosuvastatin 10mg','Rosuvastatin',['Rosuvas 10'],'cardiac','10mg',['tablet'],'1 tablet','Once daily at bedtime','Ongoing','Take at bedtime','X'),
  m('Rosuvastatin 20mg','Rosuvastatin',['Rosuvas 20'],'cardiac','20mg',['tablet'],'1 tablet','Once daily at bedtime','Ongoing','Take at bedtime','X'),
  m('Atorvastatin+Clopidogrel','Atorvastatin+Clopidogrel',['Atorva-CL'],'cardiac','10mg+75mg',['capsule'],'1 capsule','Once daily at bedtime','Ongoing','Take at bedtime','X'),
  m('Aspirin+Clopidogrel','Aspirin+Clopidogrel',['Ecosprin-AV','Clopitab-A'],'cardiac','75mg+75mg',['capsule'],'1 capsule','Once daily','Ongoing','Take after food','C'),
  m('Nitroglycerin 2.6mg','Nitroglycerin',['Nitrocontin'],'cardiac','2.6mg',['tablet'],'1 tablet','Twice daily','Ongoing','Swallow whole','C'),
  m('Isosorbide Mononitrate 20mg','Isosorbide Mononitrate',['Monotrate','Ismo'],'cardiac','20mg',['tablet'],'1 tablet','Twice daily','Ongoing','Take with water','C'),
  m('Digoxin 0.25mg','Digoxin',['Lanoxin'],'cardiac','0.25mg',['tablet'],'1 tablet','Once daily','Ongoing','Monitor levels','C'),
  m('Fenofibrate 160mg','Fenofibrate',['Lipicard','Fenolip'],'cardiac','160mg',['tablet'],'1 tablet','Once daily','Ongoing','Take with food','C'),
  m('Ezetimibe 10mg','Ezetimibe',['Ezentia','Zetia'],'cardiac','10mg',['tablet'],'1 tablet','Once daily','Ongoing','Take anytime','C'),
  m('Atorvastatin+Ezetimibe','Atorvastatin+Ezetimibe',['Atorva-EZ'],'cardiac','10mg+10mg',['tablet'],'1 tablet','Once daily at bedtime','Ongoing','Take at bedtime','X'),

  // ═══════════════════════════════════════
  // BRONCHODILATORS / RESPIRATORY
  // ═══════════════════════════════════════
  m('Salbutamol 2mg','Salbutamol',['Asthalin','Ventolin'],'bronchodilator','2mg',['tablet'],'1 tablet','Thrice daily','5 days','Take after food','C'),
  m('Salbutamol 4mg','Salbutamol',['Asthalin 4'],'bronchodilator','4mg',['tablet'],'1 tablet','Thrice daily','5 days','Take after food','C'),
  m('Salbutamol Inhaler','Salbutamol',['Asthalin Inhaler'],'bronchodilator','100mcg/puff',['inhaler'],'2 puffs','As needed','Ongoing','Shake well. Rinse mouth after use','C'),
  m('Levosalbutamol Inhaler','Levosalbutamol',['Levolin Inhaler'],'bronchodilator','50mcg/puff',['inhaler'],'2 puffs','As needed','Ongoing','Shake well','C'),
  m('Ipratropium Inhaler','Ipratropium',['Ipravent'],'bronchodilator','20mcg/puff',['inhaler'],'2 puffs','Thrice daily','Ongoing','Shake well','B'),
  m('Budesonide Inhaler','Budesonide',['Budecort','Pulmicort'],'bronchodilator','200mcg/puff',['inhaler'],'2 puffs','Twice daily','Ongoing','Rinse mouth after use','B'),
  m('Formoterol+Budesonide','Formoterol+Budesonide',['Foracort','Symbicort'],'bronchodilator','6mcg+200mcg',['inhaler'],'2 puffs','Twice daily','Ongoing','Rinse mouth after use','C'),
  m('Salmeterol+Fluticasone','Salmeterol+Fluticasone',['Seroflo','Advair'],'bronchodilator','50mcg+250mcg',['inhaler'],'2 puffs','Twice daily','Ongoing','Rinse mouth after use','C'),
  m('Theophylline 200mg','Theophylline',['Theo-Asthalin','Uniphyllin'],'bronchodilator','200mg',['tablet'],'1 tablet','Twice daily','7 days','Take after food','C'),
  m('Theophylline 300mg','Theophylline',['Deriphylline Retard'],'bronchodilator','300mg',['tablet'],'1 tablet','Twice daily','7 days','Take after food','C'),
  m('Deriphylline 150mg','Deriphylline',['Deriphylline'],'bronchodilator','150mg',['tablet'],'1 tablet','Twice daily','5 days','Take after food','C'),
  m('Tiotropium 18mcg','Tiotropium',['Tiova','Spiriva'],'bronchodilator','18mcg',['capsule'],'1 capsule (inhale)','Once daily','Ongoing','Use with HandiHaler device','C'),
  m('Montelukast 10mg','Montelukast',['Montair','Singulair'],'bronchodilator','10mg',['tablet'],'1 tablet','Once daily at bedtime','Ongoing','Take at bedtime','B'),
  m('Dextromethorphan+Phenylephrine+CPM','Cough Syrup',['Benadryl','Cheston Cold'],'bronchodilator','',['syrup'],'5 ml','Thrice daily','5 days','May cause drowsiness','C'),
  m('Ambroxol 30mg','Ambroxol',['Mucolite','Ambrolite'],'bronchodilator','30mg',['tablet'],'1 tablet','Thrice daily','5 days','Take after food','C'),
  m('Ambroxol Syrup','Ambroxol',['Mucolite Syrup'],'bronchodilator','15mg/5ml',['syrup'],'10 ml','Thrice daily','5 days','Take after food','C'),
  m('Acetylcysteine 600mg','Acetylcysteine',['Mucomix','ACC'],'bronchodilator','600mg',['tablet'],'1 tablet','Once daily','5 days','Dissolve in water','B'),

  // ═══════════════════════════════════════
  // ANTIDEPRESSANT / ANXIOLYTIC
  // ═══════════════════════════════════════
  m('Escitalopram 5mg','Escitalopram',['Nexito','Cipralex'],'antidepressant_anxiolytic','5mg',['tablet'],'1 tablet','Once daily','Ongoing','Take in morning','C'),
  m('Escitalopram 10mg','Escitalopram',['Nexito 10'],'antidepressant_anxiolytic','10mg',['tablet'],'1 tablet','Once daily','Ongoing','Take in morning','C'),
  m('Escitalopram 20mg','Escitalopram',['Nexito 20'],'antidepressant_anxiolytic','20mg',['tablet'],'1 tablet','Once daily','Ongoing','Take in morning','C'),
  m('Sertraline 25mg','Sertraline',['Daxid','Zoloft'],'antidepressant_anxiolytic','25mg',['tablet'],'1 tablet','Once daily','Ongoing','Take with food','C'),
  m('Sertraline 50mg','Sertraline',['Daxid 50'],'antidepressant_anxiolytic','50mg',['tablet'],'1 tablet','Once daily','Ongoing','Take with food','C'),
  m('Fluoxetine 20mg','Fluoxetine',['Fludac','Prozac'],'antidepressant_anxiolytic','20mg',['capsule'],'1 capsule','Once daily','Ongoing','Take in morning','C'),
  m('Amitriptyline 10mg','Amitriptyline',['Tryptomer'],'antidepressant_anxiolytic','10mg',['tablet'],'1 tablet','At bedtime','Ongoing','Take at bedtime','C'),
  m('Amitriptyline 25mg','Amitriptyline',['Tryptomer 25'],'antidepressant_anxiolytic','25mg',['tablet'],'1 tablet','At bedtime','Ongoing','Take at bedtime','C'),
  m('Clonazepam 0.25mg','Clonazepam',['Rivotril','Clonotril'],'antidepressant_anxiolytic','0.25mg',['tablet'],'1 tablet','At bedtime','14 days','Short-term use. May cause dependence','D'),
  m('Clonazepam 0.5mg','Clonazepam',['Rivotril 0.5'],'antidepressant_anxiolytic','0.5mg',['tablet'],'1 tablet','At bedtime','14 days','Short-term use. May cause dependence','D'),
  m('Alprazolam 0.25mg','Alprazolam',['Alprax','Restyl'],'antidepressant_anxiolytic','0.25mg',['tablet'],'1 tablet','At bedtime','14 days','Short-term use. May cause dependence','D'),
  m('Alprazolam 0.5mg','Alprazolam',['Alprax 0.5'],'antidepressant_anxiolytic','0.5mg',['tablet'],'1 tablet','At bedtime','14 days','Short-term use. May cause dependence','D'),
  m('Etizolam 0.25mg','Etizolam',['Etilaam','Etizest'],'antidepressant_anxiolytic','0.25mg',['tablet'],'1 tablet','At bedtime','14 days','Short-term use. Causes drowsiness','D'),
  m('Etizolam 0.5mg','Etizolam',['Etilaam 0.5'],'antidepressant_anxiolytic','0.5mg',['tablet'],'1 tablet','At bedtime','14 days','Short-term use. Causes drowsiness','D'),
  m('Mirtazapine 7.5mg','Mirtazapine',['Mirtaz'],'antidepressant_anxiolytic','7.5mg',['tablet'],'1 tablet','At bedtime','Ongoing','Take at bedtime','C'),
  m('Duloxetine 20mg','Duloxetine',['Duzela','Cymbalta'],'antidepressant_anxiolytic','20mg',['capsule'],'1 capsule','Once daily','Ongoing','Take in morning with food','C'),
  m('Venlafaxine 37.5mg','Venlafaxine',['Venlor'],'antidepressant_anxiolytic','37.5mg',['capsule'],'1 capsule','Once daily','Ongoing','Take with food','C'),
  m('Buspirone 5mg','Buspirone',['Buspin'],'antidepressant_anxiolytic','5mg',['tablet'],'1 tablet','Twice daily','Ongoing','Take with food','B'),
  m('Escitalopram+Clonazepam','Escitalopram+Clonazepam',['Nexito Plus'],'antidepressant_anxiolytic','5mg+0.25mg',['tablet'],'1 tablet','Once daily','Ongoing','Take in morning','D'),

  // ═══════════════════════════════════════
  // STEROIDS
  // ═══════════════════════════════════════
  m('Prednisolone 5mg','Prednisolone',['Omnacortil','Wysolone'],'steroid','5mg',['tablet'],'As directed','As directed','As directed','Take after food. Taper gradually','C'),
  m('Prednisolone 10mg','Prednisolone',['Omnacortil 10'],'steroid','10mg',['tablet'],'As directed','As directed','As directed','Take after food. Taper gradually','C'),
  m('Prednisolone 20mg','Prednisolone',['Omnacortil 20'],'steroid','20mg',['tablet'],'As directed','Once daily morning','As directed','Take after food. Taper gradually','C'),
  m('Methylprednisolone 4mg','Methylprednisolone',['Medrol'],'steroid','4mg',['tablet'],'As directed','As directed','As directed','Take after food','C'),
  m('Methylprednisolone 16mg','Methylprednisolone',['Medrol 16'],'steroid','16mg',['tablet'],'As directed','Once daily morning','As directed','Take after food. Taper gradually','C'),
  m('Dexamethasone 0.5mg','Dexamethasone',['Dexona','Decadron'],'steroid','0.5mg',['tablet'],'As directed','As directed','As directed','Take after food','C'),
  m('Dexamethasone 4mg','Dexamethasone',['Dexona 4'],'steroid','4mg',['tablet'],'As directed','As directed','As directed','Take after food','C'),
  m('Deflazacort 6mg','Deflazacort',['Defcort','Calcort'],'steroid','6mg',['tablet'],'As directed','Once daily morning','As directed','Take after food','C'),
  m('Deflazacort 12mg','Deflazacort',['Defcort 12'],'steroid','12mg',['tablet'],'As directed','Once daily morning','As directed','Take after food','C'),
  m('Hydrocortisone 10mg','Hydrocortisone',['Cortisone'],'steroid','10mg',['tablet'],'As directed','As directed','As directed','Take after food','C'),
  m('Betamethasone 0.5mg','Betamethasone',['Betnesol'],'steroid','0.5mg',['tablet'],'As directed','As directed','As directed','Take after food','C'),
  m('Budesonide 3mg','Budesonide',['Budez'],'steroid','3mg',['capsule'],'1 capsule','Thrice daily','8 weeks','Take in morning','C'),

  // ═══════════════════════════════════════
  // THYROID
  // ═══════════════════════════════════════
  m('Levothyroxine 25mcg','Levothyroxine',['Thyronorm','Eltroxin'],'thyroid','25mcg',['tablet'],'1 tablet','Once daily morning','Ongoing','Take on empty stomach 30 min before food','A'),
  m('Levothyroxine 50mcg','Levothyroxine',['Thyronorm 50'],'thyroid','50mcg',['tablet'],'1 tablet','Once daily morning','Ongoing','Take on empty stomach 30 min before food','A'),
  m('Levothyroxine 75mcg','Levothyroxine',['Thyronorm 75'],'thyroid','75mcg',['tablet'],'1 tablet','Once daily morning','Ongoing','Take on empty stomach 30 min before food','A'),
  m('Levothyroxine 100mcg','Levothyroxine',['Thyronorm 100'],'thyroid','100mcg',['tablet'],'1 tablet','Once daily morning','Ongoing','Take on empty stomach 30 min before food','A'),
  m('Carbimazole 5mg','Carbimazole',['Neo-Mercazole'],'thyroid','5mg',['tablet'],'1 tablet','Thrice daily','Ongoing','Take after food','D'),
  m('Carbimazole 10mg','Carbimazole',['Neo-Mercazole 10'],'thyroid','10mg',['tablet'],'1 tablet','Thrice daily','Ongoing','Take after food','D'),
  m('Methimazole 5mg','Methimazole',['Thymazole'],'thyroid','5mg',['tablet'],'As directed','Thrice daily','Ongoing','Take after food','D'),
  m('Propylthiouracil 50mg','Propylthiouracil',['PTU'],'thyroid','50mg',['tablet'],'1 tablet','Thrice daily','Ongoing','Take after food','D'),

  // ═══════════════════════════════════════
  // VITAMINS & SUPPLEMENTS
  // ═══════════════════════════════════════
  m('B Complex','Vitamin B Complex',['Becosules','Neurobion Forte'],'vitamin_supplement','',['capsule'],'1 capsule','Once daily','30 days','Take after food','A'),
  m('Iron+Folic Acid','Ferrous Fumarate+Folic Acid',['Autrin','Orofer'],'vitamin_supplement','',['capsule'],'1 capsule','Once daily','30 days','Take on empty stomach with vitamin C','A'),
  m('Calcium+Vitamin D3 500mg','Calcium+Cholecalciferol',['Shelcal','Calcimax'],'vitamin_supplement','500mg+250IU',['tablet'],'1 tablet','Twice daily','30 days','Take after food','A'),
  m('Calcium+Vitamin D3 1000mg','Calcium+Cholecalciferol',['Shelcal HD'],'vitamin_supplement','1000mg+500IU',['tablet'],'1 tablet','Once daily','30 days','Take after food','A'),
  m('Zinc 50mg','Zinc Sulfate',['Zinconia','Z&D'],'vitamin_supplement','50mg',['tablet'],'1 tablet','Once daily','14 days','Take after food','A'),
  m('Zinc 20mg','Zinc',['Zincovit'],'vitamin_supplement','20mg',['tablet'],'1 tablet','Once daily','14 days','Take after food','A'),
  m('Vitamin C 500mg','Ascorbic Acid',['Limcee','Celin'],'vitamin_supplement','500mg',['tablet'],'1 tablet','Once daily','14 days','Take after food','A'),
  m('Vitamin D3 60000 IU','Cholecalciferol',['D-Rise','Tayo'],'vitamin_supplement','60000IU',['sachet'],'1 sachet','Once weekly','8 weeks','Dissolve in milk/water','A'),
  m('Vitamin D3 1000 IU','Cholecalciferol',['D3 Must'],'vitamin_supplement','1000IU',['tablet'],'1 tablet','Once daily','Ongoing','Take after food','A'),
  m('Multivitamin','Multivitamin+Multimineral',['Supradyn','Zincovit'],'vitamin_supplement','',['tablet'],'1 tablet','Once daily','30 days','Take after food','A'),
  m('Omega-3 Fatty Acids','EPA+DHA',['Evion','MaxEPA'],'vitamin_supplement','1000mg',['capsule'],'1 capsule','Once daily','30 days','Take after food','A'),
  m('Folic Acid 5mg','Folic Acid',['Folvite'],'vitamin_supplement','5mg',['tablet'],'1 tablet','Once daily','30 days','Take after food','A'),
  m('Vitamin E 400mg','Tocopherol',['Evion 400'],'vitamin_supplement','400mg',['capsule'],'1 capsule','Once daily','30 days','Take after food','A'),
  m('Methylcobalamin 1500mcg','Methylcobalamin',['Methycobal','Meconerve'],'vitamin_supplement','1500mcg',['tablet'],'1 tablet','Once daily','30 days','Take after food','A'),
  m('Iron Sucrose Injection','Iron Sucrose',['Orofer-S','Ferinjekt'],'vitamin_supplement','100mg/5ml',['injection'],'As directed','As directed','As directed','IV infusion only','B'),
  m('Carbonyl Iron+Folic Acid+Zinc+B12','Iron Complex',['Orofer-XT','Dexorange'],'vitamin_supplement','',['capsule'],'1 capsule','Once daily','30 days','Take on empty stomach','A'),
  m('Biotin 5mg','Biotin',['Biotino','Keraglo'],'vitamin_supplement','5mg',['tablet'],'1 tablet','Once daily','30 days','Take after food','A'),

  // ═══════════════════════════════════════
  // ANTIFUNGALS
  // ═══════════════════════════════════════
  m('Fluconazole 150mg','Fluconazole',['Forcan','Zocon'],'antifungal','150mg',['capsule'],'1 capsule','Once weekly','2 weeks','Take with or without food','D'),
  m('Fluconazole 200mg','Fluconazole',['Forcan 200'],'antifungal','200mg',['capsule'],'1 capsule','Once daily','7 days','Take with or without food','D'),
  m('Itraconazole 100mg','Itraconazole',['Canditral','Itaspor'],'antifungal','100mg',['capsule'],'1 capsule','Once daily','7 days','Take with food','C'),
  m('Itraconazole 200mg','Itraconazole',['Canditral 200'],'antifungal','200mg',['capsule'],'1 capsule','Once daily','7 days','Take with food','C'),
  m('Ketoconazole 200mg','Ketoconazole',['Nizral','Fungis'],'antifungal','200mg',['tablet'],'1 tablet','Once daily','7 days','Take with food','C'),
  m('Terbinafine 250mg','Terbinafine',['Lamisil','Terbicip'],'antifungal','250mg',['tablet'],'1 tablet','Once daily','14 days','Take with or without food','B'),
  m('Clotrimazole Cream','Clotrimazole',['Candid','Canesten'],'antifungal','1%',['cream'],'Apply thin layer','Twice daily','14 days','Apply to affected area','B'),
  m('Miconazole Cream','Miconazole',['Daktarin'],'antifungal','2%',['cream'],'Apply thin layer','Twice daily','14 days','Apply to affected area','C'),
  m('Griseofulvin 250mg','Griseofulvin',['Grisovin FP'],'antifungal','250mg',['tablet'],'1 tablet','Twice daily','4 weeks','Take with fatty food','X'),

  // ═══════════════════════════════════════
  // ANTIVIRALS
  // ═══════════════════════════════════════
  m('Acyclovir 200mg','Acyclovir',['Zovirax','Cyclovir'],'antiviral','200mg',['tablet'],'1 tablet','5 times daily','5 days','Take with plenty of water','B'),
  m('Acyclovir 400mg','Acyclovir',['Zovirax 400'],'antiviral','400mg',['tablet'],'1 tablet','Thrice daily','7 days','Take with plenty of water','B'),
  m('Acyclovir 800mg','Acyclovir',['Zovirax 800'],'antiviral','800mg',['tablet'],'1 tablet','5 times daily','7 days','Take with plenty of water','B'),
  m('Valacyclovir 500mg','Valacyclovir',['Valcivir','Valtrex'],'antiviral','500mg',['tablet'],'1 tablet','Twice daily','5 days','Take with or without food','B'),
  m('Valacyclovir 1000mg','Valacyclovir',['Valcivir 1g'],'antiviral','1000mg',['tablet'],'1 tablet','Thrice daily','7 days','Take with or without food','B'),
  m('Oseltamivir 75mg','Oseltamivir',['Tamiflu','Fluvir'],'antiviral','75mg',['capsule'],'1 capsule','Twice daily','5 days','Take with food','C'),
  m('Favipiravir 200mg','Favipiravir',['Fabiflu'],'antiviral','200mg',['tablet'],'As directed','Twice daily','5 days','Take with food','X'),

  // ═══════════════════════════════════════
  // ANTIEMETICS
  // ═══════════════════════════════════════
  m('Ondansetron 4mg','Ondansetron',['Emeset','Ondem'],'antiemetic','4mg',['tablet'],'1 tablet','Thrice daily','3 days','Take before food','B'),
  m('Ondansetron 8mg','Ondansetron',['Emeset 8'],'antiemetic','8mg',['tablet'],'1 tablet','Twice daily','3 days','Take before food','B'),
  m('Domperidone 10mg','Domperidone',['Domstal','Motilium'],'antiemetic','10mg',['tablet'],'1 tablet','Thrice daily','5 days','Take 30 min before food','C'),
  m('Metoclopramide 10mg','Metoclopramide',['Perinorm','Reglan'],'antiemetic','10mg',['tablet'],'1 tablet','Thrice daily','3 days','Take 30 min before food','B'),
  m('Prochlorperazine 5mg','Prochlorperazine',['Stemetil'],'antiemetic','5mg',['tablet'],'1 tablet','Thrice daily','3 days','Take after food','C'),
  m('Doxylamine+Pyridoxine','Doxylamine+Pyridoxine',['Doxinate'],'antiemetic','10mg+10mg',['tablet'],'1 tablet','At bedtime','As directed','For pregnancy nausea','A'),

  // ═══════════════════════════════════════
  // ANTISPASMODICS
  // ═══════════════════════════════════════
  m('Dicyclomine 20mg','Dicyclomine',['Cyclopam','Meftal-Spas'],'antispasmodic','20mg',['tablet'],'1 tablet','Thrice daily','5 days','Take after food','B'),
  m('Dicyclomine+Paracetamol','Dicyclomine+Paracetamol',['Cyclopam-P'],'antispasmodic','20mg+325mg',['tablet'],'1 tablet','Thrice daily','3 days','Take after food','B'),
  m('Hyoscine Butylbromide 10mg','Hyoscine',['Buscopan'],'antispasmodic','10mg',['tablet'],'1 tablet','Thrice daily','5 days','Take after food','C'),
  m('Drotaverine 40mg','Drotaverine',['Drotin','No-Spa'],'antispasmodic','40mg',['tablet'],'1 tablet','Thrice daily','5 days','Take after food','B'),
  m('Drotaverine 80mg','Drotaverine',['Drotin DS'],'antispasmodic','80mg',['tablet'],'1 tablet','Twice daily','5 days','Take after food','B'),
  m('Mebeverine 135mg','Mebeverine',['Mebex','Colofac'],'antispasmodic','135mg',['tablet'],'1 tablet','Thrice daily','14 days','Take 20 min before food','A'),
  m('Mefenamic Acid+Dicyclomine','Mefenamic Acid+Dicyclomine',['Meftal-Spas'],'antispasmodic','250mg+10mg',['tablet'],'1 tablet','Thrice daily','3 days','Take after food','C'),
  m('Pinaverium 50mg','Pinaverium',['Dicetel'],'antispasmodic','50mg',['tablet'],'1 tablet','Thrice daily','14 days','Take with food','C'),

  // ═══════════════════════════════════════
  // LAXATIVES
  // ═══════════════════════════════════════
  m('Lactulose Syrup','Lactulose',['Duphalac','Lactihep'],'laxative','10g/15ml',['syrup'],'15 ml','Once daily','7 days','Take in morning','B'),
  m('Bisacodyl 5mg','Bisacodyl',['Dulcolax'],'laxative','5mg',['tablet'],'1-2 tablets','At bedtime','As needed','Swallow whole. Do not crush','C'),
  m('Isabgol Husk','Psyllium Husk',['Sat Isabgol','Fybogel'],'laxative','',['powder'],'1 tbsp in water','At bedtime','Ongoing','Take with plenty of water','A'),
  m('Polyethylene Glycol','PEG 3350',['Peglec','Laxopeg'],'laxative','17g',['powder'],'1 sachet in water','Once daily','7 days','Dissolve in 250ml water','C'),
  m('Sodium Picosulfate','Sodium Picosulfate',['Cremalax'],'laxative','5mg',['tablet'],'1-2 tablets','At bedtime','As needed','Take at bedtime','C'),
  m('Softovac','Softovac',['Softovac'],'laxative','',['powder'],'1-2 tsp','At bedtime','As needed','Take with water','A'),

  // ═══════════════════════════════════════
  // ANTIEPILEPTICS / NEUROPATHIC
  // ═══════════════════════════════════════
  m('Sodium Valproate 200mg','Sodium Valproate',['Epilex','Valparin'],'antiepileptic','200mg',['tablet'],'1 tablet','Twice daily','Ongoing','Take after food. Regular monitoring','D'),
  m('Sodium Valproate 500mg','Sodium Valproate',['Valparin 500'],'antiepileptic','500mg',['tablet'],'1 tablet','Twice daily','Ongoing','Take after food. Regular monitoring','D'),
  m('Carbamazepine 200mg','Carbamazepine',['Tegretol','Zen Retard'],'antiepileptic','200mg',['tablet'],'1 tablet','Twice daily','Ongoing','Take after food','D'),
  m('Carbamazepine 400mg','Carbamazepine',['Tegretol CR'],'antiepileptic','400mg',['tablet'],'1 tablet','Twice daily','Ongoing','Take after food','D'),
  m('Phenytoin 100mg','Phenytoin',['Eptoin','Dilantin'],'antiepileptic','100mg',['tablet'],'1 tablet','Thrice daily','Ongoing','Take after food. Monitor levels','D'),
  m('Levetiracetam 250mg','Levetiracetam',['Levipil','Keppra'],'antiepileptic','250mg',['tablet'],'1 tablet','Twice daily','Ongoing','Take with or without food','C'),
  m('Levetiracetam 500mg','Levetiracetam',['Levipil 500'],'antiepileptic','500mg',['tablet'],'1 tablet','Twice daily','Ongoing','Take with or without food','C'),
  m('Gabapentin 100mg','Gabapentin',['Gabapin','Neurontin'],'antiepileptic','100mg',['capsule'],'1 capsule','Thrice daily','Ongoing','Take with food','C'),
  m('Gabapentin 300mg','Gabapentin',['Gabapin 300'],'antiepileptic','300mg',['capsule'],'1 capsule','Thrice daily','Ongoing','Take with food','C'),
  m('Pregabalin 75mg','Pregabalin',['Pregalin','Lyrica'],'antiepileptic','75mg',['capsule'],'1 capsule','Twice daily','Ongoing','Take with or without food','C'),
  m('Pregabalin 150mg','Pregabalin',['Pregalin 150'],'antiepileptic','150mg',['capsule'],'1 capsule','Twice daily','Ongoing','Take with or without food','C'),
  m('Pregabalin+Methylcobalamin','Pregabalin+Methylcobalamin',['Pregalin-M','Pregaba-M'],'antiepileptic','75mg+750mcg',['capsule'],'1 capsule','Twice daily','Ongoing','Take after food','C'),
  m('Oxcarbazepine 300mg','Oxcarbazepine',['Oxetol'],'antiepileptic','300mg',['tablet'],'1 tablet','Twice daily','Ongoing','Take with food','C'),
  m('Topiramate 25mg','Topiramate',['Topamac'],'antiepileptic','25mg',['tablet'],'1 tablet','Twice daily','Ongoing','Take with or without food','D'),
  m('Lacosamide 50mg','Lacosamide',['Lacoset'],'antiepileptic','50mg',['tablet'],'1 tablet','Twice daily','Ongoing','Take with or without food','C'),
  m('Clobazam 5mg','Clobazam',['Frisium'],'antiepileptic','5mg',['tablet'],'1 tablet','At bedtime','Ongoing','Take at bedtime','C'),
  m('Clobazam 10mg','Clobazam',['Frisium 10'],'antiepileptic','10mg',['tablet'],'1 tablet','At bedtime','Ongoing','Take at bedtime','C'),

  // ═══════════════════════════════════════
  // TOPICALS
  // ═══════════════════════════════════════
  m('Povidone Iodine 5%','Povidone Iodine',['Betadine'],'topical','5%',['solution'],'Apply to wound','As needed','As needed','For external use only','D'),
  m('Silver Sulfadiazine Cream','Silver Sulfadiazine',['Silverex','Silvirin'],'topical','1%',['cream'],'Apply thin layer','Twice daily','As needed','For burn wounds','B'),
  m('Mupirocin Ointment','Mupirocin',['T-Bact','Bactroban'],'topical','2%',['ointment'],'Apply thin layer','Thrice daily','7 days','For skin infections','B'),
  m('Fusidic Acid Cream','Fusidic Acid',['Fucidin','Fucibet'],'topical','2%',['cream'],'Apply thin layer','Thrice daily','7 days','For skin infections','B'),
  m('Diclofenac Gel','Diclofenac',['Voveran Gel','Volini'],'topical','1%',['gel'],'Apply to affected area','Thrice daily','7 days','For external use only. Avoid eyes','C'),
  m('Clobetasol Cream','Clobetasol',['Tenovate','Clobeta'],'topical','0.05%',['cream'],'Apply thin layer','Twice daily','14 days','Use sparingly. Not on face','C'),
  m('Betamethasone Cream','Betamethasone',['Betnovate','Diprosone'],'topical','0.1%',['cream'],'Apply thin layer','Twice daily','14 days','Use sparingly','C'),
  m('Calamine Lotion','Calamine',['Lacto Calamine'],'topical','',['lotion'],'Apply to affected area','As needed','As needed','Shake well before use','A'),
  m('Permethrin Cream 5%','Permethrin',['Scaboma','Permite'],'topical','5%',['cream'],'Apply from neck down','Once','Single application','Leave on 8-14 hours then wash','B'),
  m('Neomycin+Beclomethasone Cream','Neomycin+Beclomethasone',['Tenovate-N'],'topical','',['cream'],'Apply thin layer','Twice daily','7 days','For infected skin conditions','C'),
  m('Acyclovir Cream 5%','Acyclovir',['Zovirax Cream'],'topical','5%',['cream'],'Apply to lesion','5 times daily','5 days','Start at first sign of cold sore','B'),
  m('Benzoyl Peroxide Gel 2.5%','Benzoyl Peroxide',['Brevoxyl','Persol'],'topical','2.5%',['gel'],'Apply thin layer','Once daily','Ongoing','For acne. Start slowly','C'),
  m('Adapalene Gel 0.1%','Adapalene',['Deriva','Differin'],'topical','0.1%',['gel'],'Apply thin layer','At bedtime','Ongoing','For acne. Avoid sun exposure','C'),
  m('Clindamycin+Adapalene Gel','Clindamycin+Adapalene',['Deriva-CMS'],'topical','1%+0.1%',['gel'],'Apply thin layer','At bedtime','Ongoing','For acne','C'),
  m('Ketoconazole Cream','Ketoconazole',['Nizral Cream'],'topical','2%',['cream'],'Apply thin layer','Twice daily','14 days','For fungal skin infections','C'),

  // ═══════════════════════════════════════
  // OPHTHALMIC
  // ═══════════════════════════════════════
  m('Moxifloxacin Eye Drops','Moxifloxacin',['Vigamox','Moxicip'],'ophthalmic','0.5%',['eye drops'],'1 drop','Four times daily','7 days','Instill in affected eye','C'),
  m('Tobramycin Eye Drops','Tobramycin',['Tobrex'],'ophthalmic','0.3%',['eye drops'],'1 drop','Four times daily','7 days','Instill in affected eye','B'),
  m('Ofloxacin Eye Drops','Ofloxacin',['Exocin','Oflox Eye'],'ophthalmic','0.3%',['eye drops'],'1 drop','Four times daily','7 days','Instill in affected eye','C'),
  m('Carboxymethylcellulose Eye Drops','Carboxymethylcellulose',['Refresh Tears','CMC'],'ophthalmic','0.5%',['eye drops'],'1-2 drops','Four times daily','Ongoing','Lubricant. Use as needed','A'),
  m('Prednisolone Eye Drops','Prednisolone Acetate',['Pred Forte'],'ophthalmic','1%',['eye drops'],'1 drop','Four times daily','7 days','Do not use long-term','C'),
  m('Timolol Eye Drops','Timolol',['Iotim','Glucomol'],'ophthalmic','0.5%',['eye drops'],'1 drop','Twice daily','Ongoing','For glaucoma','C'),
  m('Ciprofloxacin Eye Drops','Ciprofloxacin',['Ciplox Eye'],'ophthalmic','0.3%',['eye drops'],'1 drop','Four times daily','7 days','Instill in affected eye','C'),
  m('Natamycin Eye Drops','Natamycin',['Natamet'],'ophthalmic','5%',['eye drops'],'1 drop','Four times daily','14 days','For fungal eye infections','C'),
  m('Cyclopentolate Eye Drops','Cyclopentolate',['Cyclogyl'],'ophthalmic','1%',['eye drops'],'1 drop','As directed','Single use','For pupil dilation','C'),
  m('Brimonidine Eye Drops','Brimonidine',['Alphagan'],'ophthalmic','0.2%',['eye drops'],'1 drop','Twice daily','Ongoing','For glaucoma','B'),
  m('Hydroxypropyl Methylcellulose','HPMC',['Moisol','Genteal'],'ophthalmic','0.3%',['eye drops'],'1-2 drops','As needed','Ongoing','Lubricant eye drops','A'),

  // ═══════════════════════════════════════
  // ENT
  // ═══════════════════════════════════════
  m('Oxymetazoline Nasal Spray','Oxymetazoline',['Nasivion','Otrivin'],'ent','0.05%',['nasal spray'],'2 sprays each nostril','Twice daily','3 days','Do not use more than 3 days','C'),
  m('Xylometazoline Nasal Spray','Xylometazoline',['Otrivin','Xylonase'],'ent','0.1%',['nasal spray'],'2 sprays each nostril','Twice daily','3 days','Do not use more than 3 days','C'),
  m('Fluticasone Nasal Spray','Fluticasone',['Flonase','Flomist'],'ent','50mcg/spray',['nasal spray'],'2 sprays each nostril','Once daily','30 days','Use regularly for best effect','C'),
  m('Mometasone Nasal Spray','Mometasone',['Nasonex','Momate'],'ent','50mcg/spray',['nasal spray'],'2 sprays each nostril','Once daily','30 days','Use regularly','C'),
  m('Budesonide Nasal Spray','Budesonide',['Rhinocort','Budecort Nasal'],'ent','100mcg/spray',['nasal spray'],'2 sprays each nostril','Once daily','30 days','Use regularly','B'),
  m('Saline Nasal Spray','Sodium Chloride',['Nasoclear'],'ent','0.9%',['nasal spray'],'2-3 sprays each nostril','As needed','As needed','Safe for regular use','A'),
  m('Ciprofloxacin Ear Drops','Ciprofloxacin',['Ciplox Ear'],'ent','0.3%',['ear drops'],'4 drops','Twice daily','7 days','Warm drops to room temperature','C'),
  m('Neomycin+Beclomethasone Ear Drops','Neomycin+Beclomethasone',['Otosporin'],'ent','',['ear drops'],'3 drops','Thrice daily','7 days','Warm drops to room temperature','C'),

  // ═══════════════════════════════════════
  // MUSCLE RELAXANTS
  // ═══════════════════════════════════════
  m('Chlorzoxazone 250mg','Chlorzoxazone',['Myospaz','Flexon'],'muscle_relaxant','250mg',['tablet'],'1 tablet','Thrice daily','5 days','Take after food. May cause drowsiness','C'),
  m('Chlorzoxazone 500mg','Chlorzoxazone',['Myospaz Forte'],'muscle_relaxant','500mg',['tablet'],'1 tablet','Thrice daily','5 days','Take after food','C'),
  m('Chlorzoxazone+Diclofenac+Paracetamol','Chlorzoxazone+Diclofenac+Paracetamol',['Flexon-MR'],'muscle_relaxant','250mg+50mg+325mg',['tablet'],'1 tablet','Thrice daily','5 days','Take after food','C'),
  m('Thiocolchicoside 4mg','Thiocolchicoside',['Myoril'],'muscle_relaxant','4mg',['capsule'],'1 capsule','Twice daily','7 days','Take after food','C'),
  m('Thiocolchicoside 8mg','Thiocolchicoside',['Myoril 8'],'muscle_relaxant','8mg',['capsule'],'1 capsule','Twice daily','5 days','Take after food','C'),
  m('Tizanidine 2mg','Tizanidine',['Sirdalud','Tizan'],'muscle_relaxant','2mg',['tablet'],'1 tablet','Thrice daily','5 days','May cause drowsiness','C'),
  m('Tizanidine 4mg','Tizanidine',['Sirdalud 4'],'muscle_relaxant','4mg',['tablet'],'1 tablet','Thrice daily','5 days','May cause drowsiness','C'),
  m('Baclofen 10mg','Baclofen',['Liofen','Lioresal'],'muscle_relaxant','10mg',['tablet'],'1 tablet','Thrice daily','Ongoing','Take after food. Do not stop abruptly','C'),
  m('Eperisone 50mg','Eperisone',['Myonal'],'muscle_relaxant','50mg',['tablet'],'1 tablet','Thrice daily','7 days','Take after food','C'),
  m('Cyclobenzaprine 5mg','Cyclobenzaprine',['Flexeril'],'muscle_relaxant','5mg',['tablet'],'1 tablet','Thrice daily','14 days','May cause drowsiness','B'),
  m('Metaxalone 400mg','Metaxalone',['Skelaxin'],'muscle_relaxant','400mg',['tablet'],'1 tablet','Thrice daily','7 days','Take with food','B'),

  // ═══════════════════════════════════════
  // ANTICOAGULANTS
  // ═══════════════════════════════════════
  m('Warfarin 1mg','Warfarin',['Warf','Coumadin'],'anticoagulant','1mg',['tablet'],'As directed','Once daily','Ongoing','Regular INR monitoring. Consistent vitamin K diet','X'),
  m('Warfarin 2mg','Warfarin',['Warf 2'],'anticoagulant','2mg',['tablet'],'As directed','Once daily','Ongoing','Regular INR monitoring','X'),
  m('Warfarin 5mg','Warfarin',['Warf 5'],'anticoagulant','5mg',['tablet'],'As directed','Once daily','Ongoing','Regular INR monitoring','X'),
  m('Enoxaparin 40mg','Enoxaparin',['Clexane'],'anticoagulant','40mg/0.4ml',['injection'],'40mg SC','Once daily','As directed','Inject subcutaneously in abdomen','B'),
  m('Enoxaparin 60mg','Enoxaparin',['Clexane 60'],'anticoagulant','60mg/0.6ml',['injection'],'60mg SC','Twice daily','As directed','Inject subcutaneously','B'),
  m('Rivaroxaban 10mg','Rivaroxaban',['Xarelto'],'anticoagulant','10mg',['tablet'],'1 tablet','Once daily','Ongoing','Take with food','C'),
  m('Rivaroxaban 15mg','Rivaroxaban',['Xarelto 15'],'anticoagulant','15mg',['tablet'],'1 tablet','Once daily','Ongoing','Take with food','C'),
  m('Rivaroxaban 20mg','Rivaroxaban',['Xarelto 20'],'anticoagulant','20mg',['tablet'],'1 tablet','Once daily','Ongoing','Take with food','C'),
  m('Apixaban 2.5mg','Apixaban',['Eliquis'],'anticoagulant','2.5mg',['tablet'],'1 tablet','Twice daily','Ongoing','Take with or without food','B'),
  m('Apixaban 5mg','Apixaban',['Eliquis 5'],'anticoagulant','5mg',['tablet'],'1 tablet','Twice daily','Ongoing','Take with or without food','B'),
  m('Dabigatran 110mg','Dabigatran',['Pradaxa'],'anticoagulant','110mg',['capsule'],'1 capsule','Twice daily','Ongoing','Swallow whole. Do not open','C'),
  m('Dabigatran 150mg','Dabigatran',['Pradaxa 150'],'anticoagulant','150mg',['capsule'],'1 capsule','Twice daily','Ongoing','Swallow whole. Do not open','C'),

  // ═══════════════════════════════════════
  // MISCELLANEOUS COMMON COMBINATIONS
  // ═══════════════════════════════════════
  m('ORS Sachets','ORS',['Electral','Enerzal'],'miscellaneous','',['powder'],'1 sachet in 1L water','As needed','As needed','Dissolve in clean water','A'),
  m('Racecadotril 100mg','Racecadotril',['Redotril','Zetrid'],'miscellaneous','100mg',['capsule'],'1 capsule','Thrice daily','3 days','Take before food','B'),
  m('Loperamide 2mg','Loperamide',['Imodium','Eldoper'],'miscellaneous','2mg',['capsule'],'2 capsules initially, then 1 after each loose stool','As needed','2 days','Max 8 capsules/day','B'),
  m('Ursodeoxycholic Acid 150mg','UDCA',['Ursomax','Udiliv'],'miscellaneous','150mg',['tablet'],'1 tablet','Twice daily','Ongoing','Take after food','B'),
  m('Ursodeoxycholic Acid 300mg','UDCA',['Udiliv 300'],'miscellaneous','300mg',['tablet'],'1 tablet','Twice daily','Ongoing','Take after food','B'),
  m('Silymarin 140mg','Silymarin',['Silybon','Hepaprotect'],'miscellaneous','140mg',['capsule'],'1 capsule','Thrice daily','30 days','Take after food','B'),
  m('Methotrexate 2.5mg','Methotrexate',['Folitrax'],'miscellaneous','2.5mg',['tablet'],'As directed','Once weekly','Ongoing','Take folic acid. Monitor LFT/CBC','X'),
  m('Hydroxychloroquine 200mg','Hydroxychloroquine',['HCQS','Plaquenil'],'miscellaneous','200mg',['tablet'],'1 tablet','Twice daily','Ongoing','Take after food. Eye check annually','C'),
  m('Colchicine 0.5mg','Colchicine',['Colchigout'],'miscellaneous','0.5mg',['tablet'],'1 tablet','Twice daily','7 days','Take after food','C'),
  m('Allopurinol 100mg','Allopurinol',['Zyloric'],'miscellaneous','100mg',['tablet'],'1 tablet','Once daily','Ongoing','Take after food. Drink plenty of water','C'),
  m('Allopurinol 300mg','Allopurinol',['Zyloric 300'],'miscellaneous','300mg',['tablet'],'1 tablet','Once daily','Ongoing','Take after food','C'),
  m('Febuxostat 40mg','Febuxostat',['Febuget','Zurig'],'miscellaneous','40mg',['tablet'],'1 tablet','Once daily','Ongoing','Take with or without food','C'),
  m('Tamsulosin 0.4mg','Tamsulosin',['Urimax','Dynapres'],'miscellaneous','0.4mg',['capsule'],'1 capsule','Once daily','Ongoing','Take 30 min after same meal daily','B'),
  m('Silodosin 8mg','Silodosin',['Rapaflo','Silodal'],'miscellaneous','8mg',['capsule'],'1 capsule','Once daily','Ongoing','Take with food','B'),
  m('Finasteride 5mg','Finasteride',['Finax','Finpecia'],'miscellaneous','5mg',['tablet'],'1 tablet','Once daily','Ongoing','Take with or without food','X'),
  m('Dutasteride 0.5mg','Dutasteride',['Dutas','Avodart'],'miscellaneous','0.5mg',['capsule'],'1 capsule','Once daily','Ongoing','Swallow whole','X'),
  m('Solifenacin 5mg','Solifenacin',['Soliten'],'miscellaneous','5mg',['tablet'],'1 tablet','Once daily','Ongoing','Take with or without food','C'),
  m('Chlorhexidine Mouthwash','Chlorhexidine',['Hexidine','Clohex'],'miscellaneous','0.2%',['mouthwash'],'10 ml','Twice daily','14 days','Do not swallow. Rinse for 1 minute','B'),
  m('Serratiopeptidase 10mg','Serratiopeptidase',['Serra'],'miscellaneous','10mg',['tablet'],'1 tablet','Twice daily','5 days','Take on empty stomach','B'),
  m('Trypsin+Chymotrypsin','Trypsin+Chymotrypsin',['Chymoral Forte'],'miscellaneous','',['tablet'],'1 tablet','Twice daily','5 days','Take on empty stomach','C'),
];

// ═══════════════════════════════════════
// CATEGORIES
// ═══════════════════════════════════════
const MEDICINE_CATEGORIES = [
  { id: 'analgesic', name: 'Analgesics', description: 'Pain relievers' },
  { id: 'nsaid', name: 'NSAIDs', description: 'Non-steroidal anti-inflammatory drugs' },
  { id: 'antibiotic', name: 'Antibiotics', description: 'Anti-bacterial agents' },
  { id: 'antacid_ppi', name: 'Antacids / PPIs', description: 'Acid reducers and proton pump inhibitors' },
  { id: 'antihistamine', name: 'Antihistamines', description: 'Allergy medications' },
  { id: 'antidiabetic', name: 'Antidiabetics', description: 'Diabetes medications' },
  { id: 'antihypertensive', name: 'Antihypertensives', description: 'Blood pressure medications' },
  { id: 'cardiac', name: 'Cardiac / Lipid-Lowering', description: 'Heart and cholesterol medications' },
  { id: 'bronchodilator', name: 'Bronchodilators / Respiratory', description: 'Asthma and respiratory medications' },
  { id: 'antidepressant_anxiolytic', name: 'Antidepressants / Anxiolytics', description: 'Mental health medications' },
  { id: 'steroid', name: 'Steroids', description: 'Corticosteroids' },
  { id: 'thyroid', name: 'Thyroid', description: 'Thyroid medications' },
  { id: 'vitamin_supplement', name: 'Vitamins & Supplements', description: 'Nutritional supplements' },
  { id: 'antifungal', name: 'Antifungals', description: 'Anti-fungal agents' },
  { id: 'antiviral', name: 'Antivirals', description: 'Anti-viral agents' },
  { id: 'antiemetic', name: 'Antiemetics', description: 'Anti-nausea and vomiting' },
  { id: 'antispasmodic', name: 'Antispasmodics', description: 'Anti-spasm medications' },
  { id: 'laxative', name: 'Laxatives', description: 'Constipation relief' },
  { id: 'antiepileptic', name: 'Antiepileptics / Neuropathic', description: 'Seizure and nerve pain medications' },
  { id: 'topical', name: 'Topicals', description: 'Creams, ointments, and gels' },
  { id: 'ophthalmic', name: 'Ophthalmic', description: 'Eye medications' },
  { id: 'ent', name: 'ENT', description: 'Ear, nose, and throat medications' },
  { id: 'muscle_relaxant', name: 'Muscle Relaxants', description: 'Muscle spasm relief' },
  { id: 'anticoagulant', name: 'Anticoagulants', description: 'Blood thinners' },
  { id: 'miscellaneous', name: 'Miscellaneous', description: 'Other commonly prescribed medicines' },
];

// ═══════════════════════════════════════
// KNOWN DRUG INTERACTIONS
// ═══════════════════════════════════════
const KNOWN_INTERACTIONS = [
  { drug1: 'warfarin', drug2: 'aspirin', severity: 'high', description: 'Increased bleeding risk' },
  { drug1: 'warfarin', drug2: 'ibuprofen', severity: 'high', description: 'Increased bleeding risk' },
  { drug1: 'warfarin', drug2: 'diclofenac', severity: 'high', description: 'Increased bleeding risk' },
  { drug1: 'warfarin', drug2: 'metronidazole', severity: 'high', description: 'Increased anticoagulant effect' },
  { drug1: 'warfarin', drug2: 'fluconazole', severity: 'high', description: 'Increased anticoagulant effect' },
  { drug1: 'warfarin', drug2: 'ciprofloxacin', severity: 'moderate', description: 'May increase anticoagulant effect' },
  { drug1: 'warfarin', drug2: 'azithromycin', severity: 'moderate', description: 'May increase anticoagulant effect' },
  { drug1: 'warfarin', drug2: 'omeprazole', severity: 'moderate', description: 'May increase anticoagulant effect' },
  { drug1: 'metformin', drug2: 'alcohol', severity: 'high', description: 'Risk of lactic acidosis' },
  { drug1: 'metformin', drug2: 'ciprofloxacin', severity: 'moderate', description: 'Altered blood sugar levels' },
  { drug1: 'methotrexate', drug2: 'ibuprofen', severity: 'high', description: 'Increased methotrexate toxicity' },
  { drug1: 'methotrexate', drug2: 'diclofenac', severity: 'high', description: 'Increased methotrexate toxicity' },
  { drug1: 'methotrexate', drug2: 'naproxen', severity: 'high', description: 'Increased methotrexate toxicity' },
  { drug1: 'methotrexate', drug2: 'cotrimoxazole', severity: 'high', description: 'Increased methotrexate toxicity and bone marrow suppression' },
  { drug1: 'ciprofloxacin', drug2: 'theophylline', severity: 'high', description: 'Increased theophylline levels, risk of seizures' },
  { drug1: 'ciprofloxacin', drug2: 'tizanidine', severity: 'high', description: 'Greatly increased tizanidine levels' },
  { drug1: 'clarithromycin', drug2: 'atorvastatin', severity: 'high', description: 'Increased statin levels, risk of rhabdomyolysis' },
  { drug1: 'clarithromycin', drug2: 'carbamazepine', severity: 'high', description: 'Increased carbamazepine toxicity' },
  { drug1: 'erythromycin', drug2: 'atorvastatin', severity: 'high', description: 'Increased statin levels, risk of rhabdomyolysis' },
  { drug1: 'itraconazole', drug2: 'atorvastatin', severity: 'high', description: 'Increased statin levels, risk of rhabdomyolysis' },
  { drug1: 'fluconazole', drug2: 'phenytoin', severity: 'high', description: 'Increased phenytoin levels' },
  { drug1: 'aspirin', drug2: 'ibuprofen', severity: 'moderate', description: 'Reduced cardioprotective effect of aspirin' },
  { drug1: 'aspirin', drug2: 'clopidogrel', severity: 'moderate', description: 'Increased bleeding risk (often intentional)' },
  { drug1: 'clopidogrel', drug2: 'omeprazole', severity: 'moderate', description: 'Reduced antiplatelet effect of clopidogrel' },
  { drug1: 'clopidogrel', drug2: 'esomeprazole', severity: 'moderate', description: 'Reduced antiplatelet effect' },
  { drug1: 'enalapril', drug2: 'potassium', severity: 'moderate', description: 'Risk of hyperkalemia' },
  { drug1: 'ramipril', drug2: 'potassium', severity: 'moderate', description: 'Risk of hyperkalemia' },
  { drug1: 'losartan', drug2: 'potassium', severity: 'moderate', description: 'Risk of hyperkalemia' },
  { drug1: 'enalapril', drug2: 'ibuprofen', severity: 'moderate', description: 'Reduced antihypertensive effect, renal risk' },
  { drug1: 'ramipril', drug2: 'diclofenac', severity: 'moderate', description: 'Reduced antihypertensive effect, renal risk' },
  { drug1: 'amlodipine', drug2: 'simvastatin', severity: 'moderate', description: 'Increased statin levels' },
  { drug1: 'digoxin', drug2: 'amiodarone', severity: 'high', description: 'Increased digoxin levels' },
  { drug1: 'digoxin', drug2: 'clarithromycin', severity: 'high', description: 'Increased digoxin levels' },
  { drug1: 'phenytoin', drug2: 'valproate', severity: 'high', description: 'Complex interaction, altered levels of both' },
  { drug1: 'carbamazepine', drug2: 'valproate', severity: 'moderate', description: 'Reduced valproate levels' },
  { drug1: 'carbamazepine', drug2: 'oral contraceptives', severity: 'high', description: 'Reduced contraceptive efficacy' },
  { drug1: 'phenytoin', drug2: 'oral contraceptives', severity: 'high', description: 'Reduced contraceptive efficacy' },
  { drug1: 'escitalopram', drug2: 'tramadol', severity: 'high', description: 'Risk of serotonin syndrome' },
  { drug1: 'sertraline', drug2: 'tramadol', severity: 'high', description: 'Risk of serotonin syndrome' },
  { drug1: 'fluoxetine', drug2: 'tramadol', severity: 'high', description: 'Risk of serotonin syndrome' },
  { drug1: 'escitalopram', drug2: 'ondansetron', severity: 'moderate', description: 'Increased QT prolongation risk' },
  { drug1: 'azithromycin', drug2: 'ondansetron', severity: 'moderate', description: 'Increased QT prolongation risk' },
  { drug1: 'metronidazole', drug2: 'alcohol', severity: 'high', description: 'Severe disulfiram-like reaction (nausea, vomiting, flushing)' },
  { drug1: 'tinidazole', drug2: 'alcohol', severity: 'high', description: 'Disulfiram-like reaction' },
  { drug1: 'alprazolam', drug2: 'alcohol', severity: 'high', description: 'Excessive sedation, respiratory depression' },
  { drug1: 'clonazepam', drug2: 'alcohol', severity: 'high', description: 'Excessive sedation, respiratory depression' },
  { drug1: 'glimepiride', drug2: 'fluconazole', severity: 'moderate', description: 'Increased hypoglycemia risk' },
  { drug1: 'atenolol', drug2: 'clonidine', severity: 'moderate', description: 'Rebound hypertension if clonidine stopped' },
  { drug1: 'rivaroxaban', drug2: 'aspirin', severity: 'high', description: 'Increased bleeding risk' },
  { drug1: 'apixaban', drug2: 'aspirin', severity: 'high', description: 'Increased bleeding risk' },
  { drug1: 'doxycycline', drug2: 'antacids', severity: 'moderate', description: 'Reduced doxycycline absorption' },
  { drug1: 'ciprofloxacin', drug2: 'antacids', severity: 'moderate', description: 'Reduced ciprofloxacin absorption' },
  { drug1: 'levothyroxine', drug2: 'calcium', severity: 'moderate', description: 'Reduced levothyroxine absorption. Space by 4 hours' },
  { drug1: 'levothyroxine', drug2: 'iron', severity: 'moderate', description: 'Reduced levothyroxine absorption. Space by 4 hours' },
];

// ═══════════════════════════════════════
// SEARCH FUNCTION
// ═══════════════════════════════════════
function searchMedicines(query, category) {
  if (!query && !category) return MEDICINES.slice(0, 20);

  let results = MEDICINES;

  if (category) {
    results = results.filter(med => med.category === category);
  }

  if (query) {
    const q = query.toLowerCase();
    results = results.filter(med =>
      med.name.toLowerCase().includes(q) ||
      med.genericName.toLowerCase().includes(q) ||
      med.brandNames.some(b => b.toLowerCase().includes(q)) ||
      med.category.toLowerCase().includes(q)
    );
  }

  return results.slice(0, 20);
}

// ═══════════════════════════════════════
// INTERACTION CHECK FUNCTION
// ═══════════════════════════════════════
function checkInteractions(medicineNames) {
  if (!Array.isArray(medicineNames) || medicineNames.length < 2) return [];

  const names = medicineNames.map(n => n.toLowerCase());
  const found = [];

  // Also resolve generic names from MEDICINES array
  const genericNames = new Set();
  for (const name of names) {
    genericNames.add(name);
    const med = MEDICINES.find(m =>
      m.name.toLowerCase().includes(name) ||
      m.brandNames.some(b => b.toLowerCase().includes(name))
    );
    if (med) {
      genericNames.add(med.genericName.toLowerCase());
    }
  }

  const allNames = [...genericNames];

  for (const interaction of KNOWN_INTERACTIONS) {
    const d1 = interaction.drug1.toLowerCase();
    const d2 = interaction.drug2.toLowerCase();
    const hasD1 = allNames.some(n => n.includes(d1) || d1.includes(n));
    const hasD2 = allNames.some(n => n.includes(d2) || d2.includes(n));
    if (hasD1 && hasD2) {
      found.push(interaction);
    }
  }

  return found;
}

module.exports = {
  MEDICINES,
  MEDICINE_CATEGORIES,
  KNOWN_INTERACTIONS,
  searchMedicines,
  checkInteractions,
};
