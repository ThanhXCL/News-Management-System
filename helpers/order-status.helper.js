const transitions = {
  initial: ["confirmed", "cancel"],
  confirmed: ["in_progress", "cancel"],
  in_progress: ["done", "cancel"],
  done: [],
  cancel: [],
};

function allowedStatuses(order) {
  return [order.status, ...(transitions[order.status] || [])];
}

module.exports = { allowedStatuses };
