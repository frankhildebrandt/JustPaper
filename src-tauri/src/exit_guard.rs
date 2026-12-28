use std::mem;

use objc2::{define_class, msg_send, rc::Retained, sel, AnyThread, DefinedClass};
use objc2_foundation::{NSAppleEventDescriptor, NSAppleEventManager, NSObject};

const CORE_EVENT_CLASS: u32 = u32::from_be_bytes(*b"aevt");
const QUIT_APPLICATION: u32 = u32::from_be_bytes(*b"quit");

define_class!(
    #[unsafe(super(NSObject))]
    #[ivars = Box<dyn Fn()>]
    struct QuitHandler;

    impl QuitHandler {
        #[unsafe(method(handleQuit:withReply:))]
        fn handle_quit(&self, _: &NSAppleEventDescriptor, _: &NSAppleEventDescriptor) {
            self.ivars()();
        }
    }
);

impl QuitHandler {
    fn new(on_quit: impl Fn() + 'static) -> Retained<Self> {
        let handler = Self::alloc().set_ivars(Box::new(on_quit));
        // SAFETY: `init` of NSObject takes no arguments and returns the object.
        unsafe { msg_send![super(handler), init] }
    }
}

/**
 * Runs `on_quit` instead of ending the app when the system asks it to quit: from
 * the Dock, the app switcher, another app, or before logout, restart, and
 * shutdown. AppKit would terminate at once, as tao's application delegate has
 * no say in it. The request counts as accepted, so a logout waits until the app
 * has quit, and gives up after a while if it does not. Must run on the main
 * thread once the app has launched, since AppKit sets its own handler before.
 */
pub fn on_system_quit(on_quit: impl Fn() + 'static) {
    let handler = QuitHandler::new(on_quit);
    let manager = NSAppleEventManager::sharedAppleEventManager();
    // SAFETY: the selector belongs to the handler and takes an event and a reply,
    // and both codes are four characters, as the manager expects.
    unsafe {
        let () = msg_send![
            &manager,
            setEventHandler: &*handler,
            andSelector: sel!(handleQuit:withReply:),
            forEventClass: CORE_EVENT_CLASS,
            andEventID: QUIT_APPLICATION,
        ];
    }
    keep_forever(handler);
}

/// The event manager does not retain its handlers.
fn keep_forever(handler: Retained<QuitHandler>) {
    mem::forget(handler);
}

#[cfg(test)]
mod tests {
    use std::{cell::Cell, rc::Rc};

    use super::*;

    #[test]
    fn passes_every_quit_event_on() {
        let quits = Rc::new(Cell::new(0));
        let counter = quits.clone();
        let handler = QuitHandler::new(move || counter.set(counter.get() + 1));
        let event = NSAppleEventDescriptor::nullDescriptor();

        for _ in 0..2 {
            // SAFETY: the handler takes an event and a reply and returns nothing.
            unsafe {
                let () = msg_send![&handler, handleQuit: &*event, withReply: &*event];
            }
        }

        assert_eq!(quits.get(), 2);
    }
}
