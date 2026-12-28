# কাজ করে আয় — Firebase backend

এই ফোল্ডারে নতুন, আলাদা Firebase প্রকল্পের জন্য ব্যাকএন্ডের প্রাথমিক কোড রাখা হয়েছে। এটি Barguna Voice-এর Firebase প্রকল্পের সঙ্গে যুক্ত নয়।

## অন্তর্ভুক্ত
- Realtime Database-এর deny-by-default security rules
- Cloud Functions: কাজ জমা, অ্যাডমিন অনুমোদন/প্রত্যাখ্যান, উত্তোলনের আবেদন
- উত্তোলনের জন্য ব্যালেন্স রিজার্ভ; একই টাকা একাধিকবার আবেদন করা ঠেকানো
- অ্যাডমিন কাজের অনুমতি Firebase Auth custom claim `admin: true` দিয়ে যাচাই

## চালুর আগে যা আবশ্যক
1. Firebase Console-এ আলাদা নতুন প্রকল্প তৈরি করতে হবে।
2. সেই প্রকল্পে Authentication Email/Password এবং Realtime Database চালু করতে হবে।
3. Firebase CLI দিয়ে এই ফোল্ডারের `firebase.json` অনুযায়ী Database Rules ও Functions deploy করতে হবে।
4. বিশ্বস্ত প্রকল্প-মালিকের মাধ্যমে নির্দিষ্ট অ্যাডমিন UID-তে custom claim `admin: true` দিতে হবে। কখনোই ওয়েবসাইট থেকে নিজে নিজে admin claim দেওয়া যাবে না।
5. ওয়েবসাইটের লগইন, কাজ জমা ও উত্তোলন ফর্মকে REST database writes-এর বদলে এই callable Functions-এর সঙ্গে যুক্ত করতে হবে।

## টাকা প্রদান
`requestWithdrawal` শুধু আবেদন ও ব্যালেন্স রিজার্ভ করে। এটি bKash/Nagad-এ টাকা পাঠায় না। অনুমোদিত merchant/disbursement API ও বৈধ merchant credentials ছাড়া স্বয়ংক্রিয় পেমেন্ট চালু করা যাবে না। `settleWithdrawal` ইচ্ছাকৃতভাবে paid করার অনুমতি দেয় না, যতক্ষণ না বাস্তব পেমেন্ট যাচাইয়ের ব্যবস্থা যোগ করা হয়।

## অবস্থা
কোড GitHub-এ সংরক্ষিত, কিন্তু নতুন Firebase project ID/অনুমোদিত সংযোগ ছাড়া deploy বা live test করা হয়নি। তাই এটিকে এখনো চালু আয়ের সেবা বলা যাবে না।
