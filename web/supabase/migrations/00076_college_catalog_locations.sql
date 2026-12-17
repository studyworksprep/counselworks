-- Fill only blank fields on already-linked catalog records. Source: College
-- Scorecard 2026-11-02 Most-Recent-Cohorts-Institution.csv, matched by UNITID.
-- Preserve curated values, including spacing. No name matches or new records.
-- The two reversed campus labels in 00006 are handled separately below.
WITH locations(scorecard_id, city, state_region, website_url) AS (
  VALUES
    (100663, 'Birmingham', 'AL', 'https://www.uab.edu/'),
    (100858, 'Auburn', 'AL', 'https://www.auburn.edu/'),
    (104151, 'Tempe', 'AZ', 'https://www.asu.edu/'),
    (104179, 'Tucson', 'AZ', 'https://www.arizona.edu/'),
    (110404, 'Pasadena', 'CA', 'https://www.caltech.edu/'),
    (110644, 'Davis', 'CA', 'https://ucdavis.edu/'),
    (110653, 'Irvine', 'CA', 'https://www.uci.edu/'),
    (110671, 'Riverside', 'CA', 'https://www.ucr.edu/'),
    (110680, 'La Jolla', 'CA', 'https://www.ucsd.edu/'),
    (110705, 'Santa Barbara', 'CA', 'https://www.ucsb.edu/'),
    (110714, 'Santa Cruz', 'CA', 'https://www.ucsc.edu/'),
    (111948, 'Orange', 'CA', 'https://www.chapman.edu/'),
    (112260, 'Claremont', 'CA', 'https://www.cmc.edu/'),
    (115409, 'Claremont', 'CA', 'https://www.hmc.edu/'),
    (117946, 'Los Angeles', 'CA', 'https://www.lmu.edu/'),
    (120254, 'Los Angeles', 'CA', 'https://www.oxy.edu/'),
    (120883, 'Stockton', 'CA', 'https://www.pacific.edu/'),
    (121150, 'Malibu', 'CA', 'https://www.pepperdine.edu/'),
    (121257, 'Claremont', 'CA', 'https://www.pitzer.edu/'),
    (121345, 'Claremont', 'CA', 'https://www.pomona.edu/'),
    (122409, 'San Diego', 'CA', 'https://www.sdsu.edu/'),
    (122436, 'San Diego', 'CA', 'https://www.sandiego.edu/'),
    (122612, 'San Francisco', 'CA', 'https://www.usfca.edu/'),
    (122931, 'Santa Clara', 'CA', 'https://www.scu.edu/'),
    (123165, 'Claremont', 'CA', 'https://www.scrippscollege.edu/'),
    (124292, 'Santa Paula', 'CA', 'https://thomasaquinas.edu/'),
    (125763, 'Whittier', 'CA', 'https://www.whittier.edu/'),
    (126614, 'Boulder', 'CO', 'https://www.colorado.edu/'),
    (126678, 'Colorado Springs', 'CO', 'https://www.coloradocollege.edu/'),
    (126775, 'Golden', 'CO', 'https://www.mines.edu/'),
    (127060, 'Denver', 'CO', 'https://www.du.edu/'),
    (128328, 'USAF Academy', 'CO', 'https://www.usafa.edu/'),
    (128902, 'New London', 'CT', 'https://www.conncoll.edu/'),
    (129020, 'Storrs', 'CT', 'https://uconn.edu/'),
    (129242, 'Fairfield', 'CT', 'https://fairfield.edu/'),
    (130590, 'Hartford', 'CT', 'https://www.trincoll.edu/'),
    (130697, 'Middletown', 'CT', 'https://www.wesleyan.edu/'),
    (130943, 'Newark', 'DE', 'https://www.udel.edu/'),
    (131159, 'Washington', 'DC', 'https://www.american.edu/'),
    (131469, 'Washington', 'DC', 'https://www.gwu.edu/'),
    (131520, 'Washington', 'DC', 'https://www.howard.edu/'),
    (132903, 'Orlando', 'FL', 'https://www.ucf.edu/'),
    (133951, 'Miami', 'FL', 'https://www.fiu.edu/'),
    (134097, 'Tallahassee', 'FL', 'https://www.fsu.edu/'),
    (134130, 'Gainesville', 'FL', 'https://www.ufl.edu/'),
    (135726, 'Coral Gables', 'FL', 'https://www.miami.edu/'),
    (137351, 'Tampa', 'FL', 'https://www.usf.edu/'),
    (138600, 'Decatur', 'GA', 'https://www.agnesscott.edu/'),
    (139755, 'Atlanta', 'GA', 'https://www.gatech.edu/'),
    (139959, 'Athens', 'GA', 'https://www.uga.edu/'),
    (140553, 'Atlanta', 'GA', 'https://www.morehouse.edu/'),
    (141060, 'Atlanta', 'GA', 'https://www.spelman.edu/'),
    (143084, 'Rock Island', 'IL', 'https://www.augustana.edu/'),
    (145600, 'Chicago', 'IL', 'https://www.uic.edu/'),
    (145637, 'Champaign', 'IL', 'https://www.illinois.edu/'),
    (145725, 'Chicago', 'IL', 'https://www.iit.edu/'),
    (146427, 'Galesburg', 'IL', 'https://www.knox.edu/'),
    (146481, 'Lake Forest', 'IL', 'https://www.lakeforest.edu/'),
    (146719, 'Chicago', 'IL', 'https://www.luc.edu/'),
    (148016, 'Elsah', 'IL', 'https://www.principiacollege.edu/'),
    (149781, 'Wheaton', 'IL', 'https://www.wheaton.edu/'),
    (150400, 'Greencastle', 'IN', 'https://www.depauw.edu/'),
    (150455, 'Richmond', 'IN', 'https://earlham.edu/'),
    (151351, 'Bloomington', 'IN', 'https://bloomington.iu.edu/'),
    (152390, 'Notre Dame', 'IN', 'https://www.saintmarys.edu/'),
    (152673, 'Crawfordsville', 'IN', 'https://www.wabash.edu/'),
    (153384, 'Grinnell', 'IA', 'https://www.grinnell.edu/'),
    (153603, 'Ames', 'IA', 'https://www.iastate.edu/'),
    (153658, 'Iowa City', 'IA', 'https://uiowa.edu/'),
    (155317, 'Lawrence', 'KS', 'https://ku.edu/'),
    (156295, 'Berea', 'KY', 'https://www.berea.edu/'),
    (156408, 'Danville', 'KY', 'https://www.centre.edu/'),
    (157085, 'Lexington', 'KY', 'https://www.uky.edu/'),
    (160755, 'New Orleans', 'LA', 'https://tulane.edu/'),
    (160977, 'Lewiston', 'ME', 'https://www.bates.edu/'),
    (161004, 'Brunswick', 'ME', 'https://www.bowdoin.edu/'),
    (161086, 'Waterville', 'ME', 'https://www.colby.edu/'),
    (162928, 'Baltimore', 'MD', 'https://www.jhu.edu/'),
    (163268, 'Baltimore', 'MD', 'https://umbc.edu/'),
    (163286, 'College Park', 'MD', 'https://www.umd.edu/'),
    (163912, 'St. Mary''s City', 'MD', 'https://www.smcm.edu/'),
    (163976, 'Annapolis', 'MD', 'https://www.sjc.edu/'),
    (164155, 'Annapolis', 'MD', 'https://www.usna.edu/'),
    (164216, 'Chestertown', 'MD', 'https://www.washcoll.edu/'),
    (164465, 'Amherst', 'MA', 'https://www.amherst.edu/'),
    (164924, 'Chestnut Hill', 'MA', 'https://www.bc.edu/'),
    (165015, 'Waltham', 'MA', 'https://www.brandeis.edu/'),
    (165334, 'Worcester', 'MA', 'https://www.clarku.edu/'),
    (166124, 'Worcester', 'MA', 'https://www.holycross.edu/'),
    (166629, 'Amherst', 'MA', 'https://www.umass.edu/'),
    (166939, 'South Hadley', 'MA', 'https://www.mtholyoke.edu/'),
    (167358, 'Boston', 'MA', 'https://www.northeastern.edu/'),
    (167835, 'Northampton', 'MA', 'https://www.smith.edu/'),
    (167996, 'Easton', 'MA', 'https://www.stonehill.edu/'),
    (168148, 'Medford', 'MA', 'https://www.tufts.edu/'),
    (168218, 'Wellesley', 'MA', 'https://www.wellesley.edu/'),
    (168281, 'Norton', 'MA', 'https://www.wheatoncollege.edu/'),
    (168342, 'Williamstown', 'MA', 'https://www.williams.edu/'),
    (168421, 'Worcester', 'MA', 'https://www.wpi.edu/'),
    (170286, 'Hillsdale', 'MI', 'https://www.hillsdale.edu/'),
    (170301, 'Holland', 'MI', 'https://hope.edu/'),
    (170532, 'Kalamazoo', 'MI', 'https://www.kzoo.edu/'),
    (171100, 'East Lansing', 'MI', 'https://www.msu.edu/'),
    (173258, 'Northfield', 'MN', 'https://www.carleton.edu/'),
    (173647, 'Saint Peter', 'MN', 'https://gustavus.edu/'),
    (173902, 'Saint Paul', 'MN', 'https://www.macalester.edu/'),
    (174066, 'Minneapolis', 'MN', 'https://twin-cities.umn.edu/'),
    (174747, 'Saint Joseph', 'MN', 'https://csbsju.edu/'),
    (174792, 'Collegeville', 'MN', 'https://csbsju.edu/'),
    (174844, 'Northfield', 'MN', 'https://wp.stolaf.edu/'),
    (178396, 'Columbia', 'MO', 'https://missouri.edu/'),
    (179159, 'Saint Louis', 'MO', 'https://www.slu.edu/'),
    (179867, 'St. Louis', 'MO', 'https://washu.edu/'),
    (181002, 'Omaha', 'NE', 'https://www.creighton.edu/'),
    (183044, 'Durham', 'NH', 'https://www.unh.edu/'),
    (183239, 'Manchester', 'NH', 'https://www.anselm.edu/'),
    (184348, 'Madison', 'NJ', 'https://www.drew.edu/'),
    (185828, 'Newark', 'NJ', 'https://www.njit.edu/'),
    (186371, 'Camden', 'NJ', 'https://camden.rutgers.edu/'),
    (186380, 'New Brunswick', 'NJ', 'https://newbrunswick.rutgers.edu/'),
    (186399, 'Newark', 'NJ', 'https://www.newark.rutgers.edu/'),
    (186867, 'Hoboken', 'NJ', 'https://www.stevens.edu/'),
    (189088, 'Annandale-On-Hudson', 'NY', 'https://www.bard.edu/'),
    (189097, 'New York', 'NY', 'https://www.barnard.edu/'),
    (190044, 'Potsdam', 'NY', 'https://www.clarkson.edu/'),
    (190099, 'Hamilton', 'NY', 'https://www.colgate.edu/'),
    (190567, 'New York', 'NY', 'https://www.ccny.cuny.edu/'),
    (191241, 'Bronx', 'NY', 'https://www.fordham.edu/'),
    (191515, 'Clinton', 'NY', 'https://www.hamilton.edu/'),
    (191630, 'Geneva', 'NY', 'https://www.hws.edu/'),
    (194824, 'Troy', 'NY', 'https://www.rpi.edu/'),
    (195003, 'Rochester', 'NY', 'https://www.rit.edu/'),
    (195030, 'Rochester', 'NY', 'https://www.rochester.edu/'),
    (195216, 'Canton', 'NY', 'https://www.stlawu.edu/'),
    (195526, 'Saratoga Springs', 'NY', 'https://www.skidmore.edu/'),
    (196060, 'Albany', 'NY', 'https://www.albany.edu/'),
    (196079, 'Vestal', 'NY', 'https://www.binghamton.edu/'),
    (196088, 'Buffalo', 'NY', 'https://www.buffalo.edu/'),
    (196097, 'Stony Brook', 'NY', 'https://www.stonybrook.edu/'),
    (196413, 'Syracuse', 'NY', 'https://www.syracuse.edu/'),
    (196592, 'New York', 'NY', 'https://www.touro.edu/'),
    (196866, 'Schenectady', 'NY', 'https://www.union.edu/'),
    (197036, 'West Point', 'NY', 'https://www.westpoint.edu/'),
    (197133, 'Poughkeepsie', 'NY', 'https://www.vassar.edu/'),
    (197708, 'New York', 'NY', 'https://www.yu.edu/'),
    (198385, 'Davidson', 'NC', 'https://davidson.edu/'),
    (198516, 'Elon', 'NC', 'https://www.elon.edu/'),
    (199120, 'Chapel Hill', 'NC', 'https://www.unc.edu/'),
    (199139, 'Charlotte', 'NC', 'https://www.charlotte.edu/'),
    (199193, 'Raleigh', 'NC', 'https://www.ncsu.edu/'),
    (199847, 'Winston-Salem', 'NC', 'https://www.wfu.edu/'),
    (201645, 'Cleveland', 'OH', 'https://www.case.edu/'),
    (202480, 'Dayton', 'OH', 'https://udayton.edu/'),
    (202523, 'Granville', 'OH', 'https://www.denison.edu/'),
    (203535, 'Gambier', 'OH', 'https://www.kenyon.edu/'),
    (204024, 'Oxford', 'OH', 'https://miamioh.edu/'),
    (204501, 'Oberlin', 'OH', 'https://www.oberlin.edu/'),
    (204796, 'Columbus', 'OH', 'https://www.osu.edu/'),
    (206589, 'Wooster', 'OH', 'https://wooster.edu/'),
    (207500, 'Norman', 'OK', 'https://www.ou.edu/'),
    (209542, 'Corvallis', 'OR', 'https://oregonstate.edu/'),
    (209551, 'Eugene', 'OR', 'https://www.uoregon.edu/'),
    (209922, 'Portland', 'OR', 'https://www.reed.edu/'),
    (210401, 'Salem', 'OR', 'https://www.willamette.edu/'),
    (210669, 'Meadville', 'PA', 'https://allegheny.edu/'),
    (211273, 'Bryn Mawr', 'PA', 'https://www.brynmawr.edu/'),
    (211291, 'Lewisburg', 'PA', 'https://www.bucknell.edu/'),
    (211440, 'Pittsburgh', 'PA', 'https://www.cmu.edu/'),
    (212009, 'Carlisle', 'PA', 'https://www.dickinson.edu/'),
    (212054, 'Philadelphia', 'PA', 'https://drexel.edu/'),
    (212577, 'Lancaster', 'PA', 'https://www.fandm.edu/'),
    (212674, 'Gettysburg', 'PA', 'https://www.gettysburg.edu/'),
    (212911, 'Haverford', 'PA', 'https://www.haverford.edu/'),
    (213251, 'Huntingdon', 'PA', 'https://www.juniata.edu/'),
    (213385, 'Easton', 'PA', 'https://www.lafayette.edu/'),
    (213543, 'Bethlehem', 'PA', 'https://www.lehigh.edu/'),
    (214175, 'Allentown', 'PA', 'https://www.muhlenberg.edu/'),
    (214777, 'University Park', 'PA', 'https://psu.edu/'),
    (215293, 'Pittsburgh', 'PA', 'https://www.pitt.edu/'),
    (216287, 'Swarthmore', 'PA', 'https://www.swarthmore.edu/'),
    (216339, 'Philadelphia', 'PA', 'https://www.temple.edu/'),
    (216366, 'Philadelphia', 'PA', 'https://www.jefferson.edu/'),
    (216524, 'Collegeville', 'PA', 'https://www.ursinus.edu/'),
    (216597, 'Villanova', 'PA', 'https://www.villanova.edu/'),
    (216667, 'Washington', 'PA', 'https://www.washjeff.edu/'),
    (217882, 'Clemson', 'SC', 'https://www.clemson.edu/'),
    (218070, 'Greenville', 'SC', 'https://www.furman.edu/'),
    (218663, 'Columbia', 'SC', 'https://www.sc.edu/'),
    (218973, 'Spartanburg', 'SC', 'https://www.wofford.edu/'),
    (221351, 'Memphis', 'TN', 'https://www.rhodes.edu/'),
    (221519, 'Sewanee', 'TN', 'https://www.sewanee.edu/'),
    (221759, 'Knoxville', 'TN', 'https://www.utk.edu/'),
    (222983, 'Sherman', 'TX', 'https://www.austincollege.edu/'),
    (223232, 'Waco', 'TX', 'https://www.baylor.edu/'),
    (225511, 'Houston', 'TX', 'https://www.uh.edu/'),
    (228246, 'Dallas', 'TX', 'https://www.smu.edu/'),
    (228343, 'Georgetown', 'TX', 'https://www.southwestern.edu/'),
    (228723, 'College Station', 'TX', 'https://www.tamu.edu/'),
    (228778, 'Austin', 'TX', 'https://www.utexas.edu/'),
    (228787, 'Richardson', 'TX', 'https://www.utdallas.edu/'),
    (228875, 'Fort Worth', 'TX', 'https://www.tcu.edu/'),
    (229267, 'San Antonio', 'TX', 'https://new.trinity.edu/'),
    (230038, 'Provo', 'UT', 'https://byu.edu/'),
    (230959, 'Middlebury', 'VT', 'https://www.middlebury.edu/college/'),
    (231174, 'Burlington', 'VT', 'https://www.uvm.edu/'),
    (231624, 'Williamsburg', 'VA', 'https://www.wm.edu/'),
    (232186, 'Fairfax', 'VA', 'https://www.gmu.edu/'),
    (233374, 'University of Richmond', 'VA', 'https://www.richmond.edu/'),
    (233921, 'Blacksburg', 'VA', 'https://www.vt.edu/'),
    (234030, 'Richmond', 'VA', 'https://www.vcu.edu/'),
    (234085, 'Lexington', 'VA', 'https://www.vmi.edu/'),
    (234207, 'Lexington', 'VA', 'https://www.wlu.edu/'),
    (235316, 'Spokane', 'WA', 'https://www.gonzaga.edu/'),
    (236328, 'Tacoma', 'WA', 'https://www.pugetsound.edu/'),
    (236948, 'Seattle', 'WA', 'https://www.washington.edu/'),
    (237057, 'Walla Walla', 'WA', 'https://www.whitman.edu/'),
    (238333, 'Beloit', 'WI', 'https://www.beloit.edu/'),
    (239017, 'Appleton', 'WI', 'https://www.lawrence.edu/'),
    (239105, 'Milwaukee', 'WI', 'https://www.marquette.edu/'),
    (240444, 'Madison', 'WI', 'https://www.wisc.edu/'),
    (243780, 'West Lafayette', 'IN', 'https://www.purdue.edu/'),
    (399911, 'Aliso Viejo', 'CA', 'https://www.soka.edu/'),
    (445188, 'Merced', 'CA', 'https://ucmerced.edu/')
)
UPDATE public.colleges AS c
SET city = CASE WHEN coalesce(c.city, '') ~ '^\s*$' THEN l.city ELSE c.city END,
    state_region = CASE WHEN coalesce(c.state_region, '') ~ '^\s*$' THEN l.state_region ELSE c.state_region END,
    website_url = CASE WHEN coalesce(c.website_url, '') ~ '^\s*$' THEN l.website_url ELSE c.website_url END
FROM locations AS l
WHERE c.scorecard_id = l.scorecard_id
  AND (coalesce(c.city, '') ~ '^\s*$'
       OR coalesce(c.state_region, '') ~ '^\s*$'
       OR coalesce(c.website_url, '') ~ '^\s*$');


-- The 00006 seed attached the Long Beach label, slug and rank to Fullerton’s
-- UNITID and vice versa. The synced data and Scorecard discrepancy proposals
-- already follow the correct UNITIDs. Only repair the exact untouched seed pair
-- if neither campus has been used. Never move an existing student selection.
DO $repair$
DECLARE
  fullerton uuid;
  long_beach uuid;
BEGIN
  SELECT id INTO fullerton FROM public.colleges
    WHERE scorecard_id = 110565 AND slug = 'csu-long-beach'
      AND name = 'California State University, Long Beach' AND usnews_national_rank = 127
    FOR UPDATE;
  SELECT id INTO long_beach FROM public.colleges
    WHERE scorecard_id = 110583 AND slug = 'csu-fullerton'
      AND name = 'California State University, Fullerton' AND usnews_national_rank = 132
    FOR UPDATE;
  IF fullerton IS NULL OR long_beach IS NULL THEN RETURN; END IF;

  IF EXISTS (SELECT 1 FROM public.colleges WHERE id IN (fullerton, long_beach)
               AND (city IS NOT NULL OR state_region IS NOT NULL OR website_url IS NOT NULL
                 OR usnews_business_rank IS NOT NULL OR usnews_liberal_arts_rank IS NOT NULL
                 OR application_platform IS NOT NULL OR country IS DISTINCT FROM 'US'))
     OR EXISTS (SELECT 1 FROM public.student_colleges WHERE college_id IN (fullerton, long_beach))
     OR EXISTS (SELECT 1 FROM public.student_college_suggestions WHERE college_id IN (fullerton, long_beach))
     OR EXISTS (SELECT 1 FROM public.applications WHERE college_id IN (fullerton, long_beach))
     OR EXISTS (SELECT 1 FROM public.essay_prompts WHERE college_id IN (fullerton, long_beach))
     OR EXISTS (SELECT 1 FROM public.college_contacts WHERE college_id IN (fullerton, long_beach))
     OR EXISTS (SELECT 1 FROM public.student_interview_answers
                WHERE structured_response->'optionIds' ?| ARRAY[fullerton::text, long_beach::text])
     OR EXISTS (SELECT 1 FROM public.college_prompt_sets WHERE scorecard_id IN (110565, 110583))
     OR EXISTS (SELECT 1 FROM public.college_discrepancy_flags WHERE college_id IN (fullerton, long_beach)
                  AND (status <> 'pending' OR kind <> 'field_diff')) THEN
    RAISE NOTICE 'Cal State campuses require review. Existing values and references were preserved.';
    RETURN;
  END IF;

  -- Slugs are unique. The temporary value exists only within this statement.
  UPDATE public.colleges SET slug = 'repair-' || fullerton::text WHERE id = fullerton;
  UPDATE public.colleges
     SET name = 'California State University, Long Beach', slug = 'csu-long-beach',
         usnews_national_rank = 127, city = 'Long Beach', state_region = 'CA',
         website_url = 'https://www.csulb.edu/'
   WHERE id = long_beach;
  UPDATE public.colleges
     SET name = 'California State University, Fullerton', slug = 'csu-fullerton',
         usnews_national_rank = 132, city = 'Fullerton', state_region = 'CA',
         website_url = 'https://www.fullerton.edu/'
   WHERE id = fullerton;
END $repair$;
