insert into public.categories(id,slug,name_en,name_km) values
  ('10000000-0000-4000-8000-000000000001','old-testament','Old Testament','សញ្ញាចាស់'),
  ('10000000-0000-4000-8000-000000000002','new-testament','New Testament','សញ្ញាថ្មី'),
  ('10000000-0000-4000-8000-000000000003','biblical-theology','Biblical Theology','ទេវវិទ្យាព្រះគម្ពីរ'),
  ('10000000-0000-4000-8000-000000000004','christian-foundations','Christian Foundations','មូលដ្ឋានគ្រឹះគ្រីស្ទបរិស័ទ'),
  ('10000000-0000-4000-8000-000000000005','spiritual-growth','Spiritual Growth','ការលូតលាស់ខាងវិញ្ញាណ'),
  ('10000000-0000-4000-8000-000000000006','church-leadership','Church Leadership','ភាពជាអ្នកដឹកនាំក្រុមជំនុំ'),
  ('10000000-0000-4000-8000-000000000007','ministry-discipleship','Ministry and Discipleship','ព័ន្ធកិច្ច និងការបង្កើតសិស្ស'),
  ('10000000-0000-4000-8000-000000000008','prayer-worship','Prayer and Worship','ការអធិស្ឋាន និងការថ្វាយបង្គំ'),
  ('10000000-0000-4000-8000-000000000009','evangelism-missions','Evangelism and Missions','ការផ្សាយដំណឹងល្អ និងបេសកកម្ម'),
  ('10000000-0000-4000-8000-000000000010','christian-ethics','Christian Ethics','សីលធម៌គ្រីស្ទបរិស័ទ'),
  ('10000000-0000-4000-8000-000000000011','pastoral-ministry','Pastoral Ministry','ព័ន្ធកិច្ចគង្វាល'),
  ('10000000-0000-4000-8000-000000000012','biblical-interpretation','Biblical Interpretation','ការបកស្រាយព្រះគម្ពីរ'),
  ('10000000-0000-4000-8000-000000000013','youth-ministry','Youth Ministry','ព័ន្ធកិច្ចយុវជន'),
  ('10000000-0000-4000-8000-000000000014','church-history','Church History','ប្រវត្តិសាស្ត្រក្រុមជំនុំ')
on conflict (slug) do nothing;
