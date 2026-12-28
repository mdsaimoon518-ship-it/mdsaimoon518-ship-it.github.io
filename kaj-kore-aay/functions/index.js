const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { initializeApp } = require("firebase-admin/app");
const { getDatabase } = require("firebase-admin/database");

initializeApp();
const db = getDatabase();

const TASKS = {
  quiz: { title: "বাংলা সাধারণ জ্ঞান", points: 20, answer: "শাপলা" },
  survey: { title: "আপনার মতামত", points: 30, answer: null },
  safe: { title: "ডিজিটাল নিরাপত্তা", points: 25, answer: "অক্ষর, সংখ্যা ও চিহ্ন" }
};
const clean = (v) => String(v || "").trim();
const normalize = (v) => clean(v).replace(/\\s/g, "").toLocaleLowerCase("bn");

function requireUser(request) {
  if (!request.auth) throw new HttpsError("unauthenticated", "প্রথমে লগইন করুন।");
  return request.auth.uid;
}
function requireAdmin(request) {
  const uid = requireUser(request);
  if (request.auth.token.admin !== true) {
    throw new HttpsError("permission-denied", "অ্যাডমিন অনুমতি প্রয়োজন।");
  }
  return uid;
}

exports.submitTask = onCall(async (request) => {
  const uid = requireUser(request);
  const taskId = clean(request.data?.taskId);
  const answer = clean(request.data?.answer);
  const task = TASKS[taskId];
  if (!task) throw new HttpsError("invalid-argument", "কাজটি পাওয়া যায়নি।");
  if (answer.length < 2 || answer.length > 1000) {
    throw new HttpsError("invalid-argument", "উত্তর ২ থেকে ১০০০ অক্ষরের মধ্যে দিন।");
  }
  if (task.answer && normalize(answer) !== normalize(task.answer)) {
    throw new HttpsError("invalid-argument", "উত্তরটি সঠিক হয়নি।");
  }
  const existing = await db.ref("submissions/" + uid).get();
  if (existing.exists() && Object.values(existing.val()).some(x => x.taskId === taskId && x.status !== "rejected")) {
    throw new HttpsError("already-exists", "এই কাজটি আগে জমা দেওয়া হয়েছে।");
  }
  const ref = db.ref("submissions/" + uid).push();
  await ref.set({
    taskId, title: task.title, answer, requestedPoints: task.points,
    status: "pending", createdAt: Date.now()
  });
  return { submissionId: ref.key, status: "pending" };
});

exports.approveSubmission = onCall(async (request) => {
  requireAdmin(request);
  const uid = clean(request.data?.uid);
  const submissionId = clean(request.data?.submissionId);
  const decision = clean(request.data?.decision);
  if (!uid || !submissionId || !["approve", "reject"].includes(decision)) {
    throw new HttpsError("invalid-argument", "সঠিক আবেদন ও সিদ্ধান্ত দিন।");
  }
  const ref = db.ref("submissions/" + uid + "/" + submissionId);
  let awarded = 0;
  const result = await ref.transaction(item => {
    if (!item || item.status !== "pending") return;
    item.status = decision === "approve" ? "approved" : "rejected";
    item.reviewedAt = Date.now();
    if (decision === "approve") awarded = Number(item.requestedPoints || 0);
    return item;
  });
  if (!result.committed) throw new HttpsError("failed-precondition", "আবেদনটি আর Pending নেই।");
  if (decision === "approve") {
    await db.ref("users/" + uid + "/points").transaction(v => Number(v || 0) + awarded);
  }
  return { status: result.snapshot.val().status, awardedPoints: awarded };
});

exports.requestWithdrawal = onCall(async (request) => {
  const uid = requireUser(request);
  const method = clean(request.data?.method);
  const number = clean(request.data?.number);
  const amount = Number(request.data?.amount);
  if (!["bKash", "Nagad"].includes(method) || !/^01[3-9]\\d{8}$/.test(number) ||
      !Number.isInteger(amount) || amount < 50 || amount > 50000) {
    throw new HttpsError("invalid-argument", "সঠিক মাধ্যম, নম্বর এবং ৫০–৫০,০০০ টাকার পরিমাণ দিন।");
  }
  const needed = amount * 100;
  const userRef = db.ref("users/" + uid);
  let failure = false;
  const reservation = await userRef.transaction(user => {
    user = user || { points: 0, reservedPoints: 0 };
    const available = Number(user.points || 0) - Number(user.reservedPoints || 0);
    if (available < needed) { failure = true; return; }
    user.reservedPoints = Number(user.reservedPoints || 0) + needed;
    return user;
  });
  if (!reservation.committed || failure) {
    throw new HttpsError("failed-precondition", "পর্যাপ্ত উত্তোলনযোগ্য ব্যালেন্স নেই।");
  }
  const ref = db.ref("withdrawals/" + uid).push();
  try {
    await ref.set({ method, number, amount, reservedPoints: needed, status: "pending", createdAt: Date.now() });
  } catch (e) {
    await userRef.child("reservedPoints").transaction(v => Math.max(0, Number(v || 0) - needed));
    throw new HttpsError("internal", "আবেদন সংরক্ষণ করা যায়নি।");
  }
  return { withdrawalId: ref.key, status: "pending" };
});

exports.settleWithdrawal = onCall(async (request) => {
  requireAdmin(request);
  const uid = clean(request.data?.uid);
  const withdrawalId = clean(request.data?.withdrawalId);
  const decision = clean(request.data?.decision);
  if (!uid || !withdrawalId || !["paid", "reject"].includes(decision)) {
    throw new HttpsError("invalid-argument", "সঠিক আবেদন ও সিদ্ধান্ত দিন।");
  }
  const ref = db.ref("withdrawals/" + uid + "/" + withdrawalId);
  const snap = await ref.get();
  const item = snap.val();
  if (!item || item.status !== "pending") throw new HttpsError("failed-precondition", "আবেদনটি আর Pending নেই।");
  if (decision === "paid") {
    throw new HttpsError("failed-precondition", "প্রথমে অনুমোদিত পেমেন্ট চ্যানেলে টাকা পাঠিয়ে, তারপর paid নিশ্চিত করার প্রশাসনিক প্রক্রিয়া যুক্ত করতে হবে। এই ফাংশন নিজে টাকা পাঠায় না।");
  }
  await db.ref("users/" + uid + "/reservedPoints").transaction(v => Math.max(0, Number(v || 0) - Number(item.reservedPoints || 0)));
  await ref.update({ status: "rejected", reviewedAt: Date.now() });
  return { status: "rejected" };
});
